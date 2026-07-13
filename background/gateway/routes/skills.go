package routes

import (
	"archive/zip"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/gateway/middleware"
	"strings"

	"github.com/gin-gonic/gin"
)

// RegisterSkillRoutes 注册技能相关路由
func RegisterSkillRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	skillRouter := router.Group("/skills")
	{
		// 获取所有技能列表
		skillRouter.GET("", middleware.AuthenticateToken(), func(c *gin.Context) {
			if logger != nil {
				logger.Info("[SkillsRoute] GET / - Getting all skills")
			}

			skillManager := serverids.GetSkillManager()
			skills := skillManager.GetSkills()
			if logger != nil {
				logger.Info("[SkillsRoute] Found skills count: %d", len(skills))
			}

			// 转换为前端期望的格式
			skillList := make([]gin.H, 0, len(skills))
			for _, skill := range skills {
				skillList = append(skillList, gin.H{
					"name":      skill.Name,
					"describe":  skill.Describe,
					"prompt":    skill.Prompt,
					"global":    skill.Global,
					"isEnabled": skill.IsEnabled,
				})
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    skillList,
			})
		})

		// 上传并导入技能压缩包
		// 注意：此路由必须在 POST / 之前，避免路由匹配问题
		skillRouter.POST("/upload", middleware.AuthenticateToken(), func(c *gin.Context) {
			file, err := c.FormFile("file")
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "未上传文件",
				})
				return
			}

			if logger != nil {
				logger.Info("[SkillsRoute] Uploading skill package:", file.Filename, "size:", file.Size)
			}

			// 检查文件扩展名
			ext := strings.ToLower(filepath.Ext(file.Filename))
			if ext != ".zip" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "仅支持 .zip 格式的文件",
				})
				return
			}

			skillManager := serverids.GetSkillManager()
			config := serverids.GetPowerClawConfig()

			// 创建临时目录
			uploadDir := filepath.Join(config.GetRootDir(), ".tmp", "uploads")
			if err := os.MkdirAll(uploadDir, 0755); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建上传目录失败",
				})
				return
			}

			// 保存上传的文件
			zipPath := filepath.Join(uploadDir, file.Filename)
			if err := c.SaveUploadedFile(file, zipPath); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存上传文件失败",
				})
				return
			}

			if logger != nil {
				logger.Info("[SkillsRoute] File saved to:", zipPath)
			}

			// 解压目录
			zipFileName := strings.TrimSuffix(file.Filename, ".zip")
			extractDir := filepath.Join(uploadDir, zipFileName)

			// 如果解压目录已存在，先删除
			if _, err := os.Stat(extractDir); err == nil {
				os.RemoveAll(extractDir)
			}

			// 解压 ZIP 文件
			if err := unzipFile(zipPath, extractDir); err != nil {
				os.Remove(zipPath)
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "解压 ZIP 文件失败: " + err.Error(),
				})
				return
			}

			if logger != nil {
				logger.Info("[SkillsRoute] Extraction completed to:", extractDir)
			}

			// 查找技能根目录（包含 skill.md 的目录）
			skillRootDir := findSkillRootDir(extractDir)
			if skillRootDir == "" {
				if logger != nil {
					logger.Warn("[SkillsRoute] skill.md not found in extracted package")
				}
				os.RemoveAll(extractDir)
				os.Remove(zipPath)
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "无效的技能包：未找到 skill.md 文件",
				})
				return
			}

			if logger != nil {
				logger.Info("[SkillsRoute] Found skill root directory:", skillRootDir)
			}

			// 检查是否和现有技能重名
			dirName := filepath.Base(skillRootDir)
			existingSkills := skillManager.GetSkills()
			for _, s := range existingSkills {
				if s.Name == dirName {
					if logger != nil {
						logger.Warn("[SkillsRoute] Skill name conflict:", dirName)
					}
					os.RemoveAll(extractDir)
					os.Remove(zipPath)
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   fmt.Sprintf("Skill \"%s\" already exists", dirName),
					})
					return
				}
			}

			// 将技能目录复制到 config.rootDir/skills/<skill_name>
			targetSkillDir := filepath.Join(getConfig().GetRootDir(), "skills", dirName)

			if logger != nil {
				logger.Info("[SkillsRoute] Copying skill from", skillRootDir, "to", targetSkillDir)
			}

			// 确保目标目录不存在
			if _, err := os.Stat(targetSkillDir); err == nil {
				os.RemoveAll(targetSkillDir)
			}

			// 复制技能目录到目标位置
			if err := copyDirectory(skillRootDir, targetSkillDir); err != nil {
				if logger != nil {
					logger.Error("[SkillsRoute] Failed to copy skill directory:", err)
				}
				os.RemoveAll(extractDir)
				os.Remove(zipPath)
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "复制技能目录失败: " + err.Error(),
				})
				return
			}

			// 调用 addByDir 导入技能（使用目标路径）
			if logger != nil {
				logger.Info("[SkillsRoute] Calling skillManager.AddByDir with:", targetSkillDir)
			}

			if err := skillManager.AddByDir(targetSkillDir); err != nil {
				if logger != nil {
					logger.Error("[SkillsRoute] Failed to add skill:", err)
				}
				os.RemoveAll(targetSkillDir)
				os.RemoveAll(extractDir)
				os.Remove(zipPath)
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "导入技能失败: " + err.Error(),
				})
				return
			}

			if logger != nil {
				logger.Info("[SkillsRoute] skillManager.AddByDir completed successfully")
			}

			actualSkillName := dirName

			// 清理临时文件（保留目标目录）
			os.RemoveAll(extractDir)
			os.Remove(zipPath)

			if logger != nil {
				logger.Info("[SkillsRoute] Cleanup completed, imported skill:", actualSkillName)
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": fmt.Sprintf("Skill \"%s\" imported successfully", actualSkillName),
				"data":    gin.H{"name": actualSkillName},
			})
		})

		// 获取单个技能详情
		skillRouter.GET("/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			skillManager := serverids.GetSkillManager()
			skill, err := skillManager.GetSkill(name)
			if err != nil || skill == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "技能不存在",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"name":     skill.Name,
					"describe": skill.Describe,
					"prompt":   skill.Prompt,
					"global":   skill.Global,
				},
			})
		})

		// 创建技能
		skillRouter.POST("/", middleware.AuthenticateToken(), func(c *gin.Context) {
			var skillData messages.Skill
			if err := c.ShouldBindJSON(&skillData); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 验证必填字段
			if skillData.Name == "" || skillData.Describe == "" || skillData.Prompt == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "名称、描述和提示词为必填项",
				})
				return
			}

			skillManager := serverids.GetSkillManager()
			createdSkill, err := skillManager.CreateSkill(skillData)
			if err != nil {
				if logger != nil {
					logger.Error("[SkillsRoute] Error creating skill:", err)
				}
				if strings.Contains(err.Error(), "already exists") || strings.Contains(err.Error(), "已存在") {
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "创建技能失败",
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "技能创建成功",
				"data":    createdSkill,
			})
		})

		// 更新技能
		skillRouter.PUT("/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			var skillData messages.Skill
			if err := c.ShouldBindJSON(&skillData); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			skillManager := serverids.GetSkillManager()
			// 先读取现有的技能
			existingSkill, err := skillManager.GetSkill(name)
			if err != nil || existingSkill == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "技能不存在",
				})
				return
			}

			// 合并更新数据，保持原有值如果没有提供新值
			updatedSkill := *existingSkill

			if skillData.Describe != "" {
				updatedSkill.Describe = skillData.Describe
			}
			if skillData.Prompt != "" {
				updatedSkill.Prompt = skillData.Prompt
			}
			// Global 字段直接使用新值
			updatedSkill.Global = skillData.Global

			result, err := skillManager.UpdateSkill(updatedSkill)
			if err != nil {
				if logger != nil {
					logger.Error("[SkillsRoute] Error updating skill:", err)
				}
				if strings.Contains(err.Error(), "not found") {
					c.JSON(http.StatusNotFound, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "更新技能失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "技能更新成功",
				"data":    result,
			})
		})

		// 删除技能
		skillRouter.DELETE("/:name", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			skillManager := serverids.GetSkillManager()
			if err := skillManager.DeleteSkill(name); err != nil {
				if logger != nil {
					logger.Error("[SkillsRoute] Error deleting skill:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除技能失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "技能删除成功",
				"data":    gin.H{"name": name},
			})
		})

		// 禁用/启用技能
		skillRouter.POST("/:name/disable", middleware.AuthenticateToken(), func(c *gin.Context) {
			name := c.Param("name")
			var req struct {
				Disabled bool `json:"disabled"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "disabled 字段必须是布尔值",
				})
				return
			}

			skillManager := serverids.GetSkillManager()
			var err error
			if req.Disabled {
				err = skillManager.DisableSkill(name)
			} else {
				err = skillManager.EnableSkill(name)
			}

			if err != nil {
				if logger != nil {
					logger.Error("[SkillsRoute] Error toggling skill:", err)
				}
				if strings.Contains(err.Error(), "not found") {
					c.JSON(http.StatusNotFound, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "切换技能状态失败",
				})
				return
			}

			var message string
			if req.Disabled {
				message = "Skill disabled successfully"
			} else {
				message = "Skill enabled successfully"
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": message,
				"data":    gin.H{"name": name, "disabled": req.Disabled},
			})
		})
	}
}

// unzipFile 解压 ZIP 文件到指定目录
func unzipFile(zipPath, destDir string) error {
	r, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer r.Close()

	// 确保目标目录存在
	if err := os.MkdirAll(destDir, 0755); err != nil {
		return err
	}

	for _, f := range r.File {
		// 构建完整路径
		fpath := filepath.Join(destDir, f.Name)

		// 使用 filepath.Rel 检查路径是否安全（防止路径遍历攻击）
		rel, err := filepath.Rel(destDir, fpath)
		if err != nil || strings.HasPrefix(rel, "..") || strings.Contains(rel, `\..`) || strings.Contains(rel, `/..`) {
			return fmt.Errorf("非法文件路径: %s", f.Name)
		}

		if f.FileInfo().IsDir() {
			// 创建目录
			os.MkdirAll(fpath, 0755)
			continue
		}

		// 创建文件的父目录
		if err := os.MkdirAll(filepath.Dir(fpath), 0755); err != nil {
			return err
		}

		// 创建文件
		outFile, err := os.OpenFile(fpath, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, f.Mode())
		if err != nil {
			return err
		}

		rc, err := f.Open()
		if err != nil {
			outFile.Close()
			return err
		}

		_, err = io.Copy(outFile, rc)
		outFile.Close()
		rc.Close()

		if err != nil {
			return err
		}
	}

	return nil
}

// findSkillMd 在目录中查找 skill.md（不区分大小写）
func findSkillMd(dir string) string {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return ""
	}

	for _, entry := range entries {
		if !entry.IsDir() && strings.ToLower(entry.Name()) == "skill.md" {
			return entry.Name()
		}
	}

	return ""
}

// findSkillRootDir 查找包含 skill.md 的技能根目录
func findSkillRootDir(extractDir string) string {
	// 情况1: 根目录直接包含 skill.md
	if findSkillMd(extractDir) != "" {
		return extractDir
	}

	// 遍历所有子目录，查找包含 skill.md 的目录
	entries, err := os.ReadDir(extractDir)
	if err != nil {
		return ""
	}

	// 系统目录列表
	systemDirs := map[string]bool{
		"__MACOSX":  true,
		".DS_Store": true,
	}

	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}

		// 跳过系统目录
		if systemDirs[entry.Name()] {
			continue
		}

		subDirPath := filepath.Join(extractDir, entry.Name())
		if findSkillMd(subDirPath) != "" {
			return subDirPath
		}
	}

	return ""
}

// copyDirectory 递归复制目录
func copyDirectory(src, dest string) error {
	// 确保目标目录存在
	if err := os.MkdirAll(dest, 0755); err != nil {
		return err
	}

	// 遍历源目录
	return filepath.Walk(src, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}

		// 获取相对路径
		relPath, err := filepath.Rel(src, path)
		if err != nil {
			return err
		}

		// 构建目标路径
		targetPath := filepath.Join(dest, relPath)

		if info.IsDir() {
			return os.MkdirAll(targetPath, 0755)
		}

		// 复制文件
		return copyFile(path, targetPath)
	})
}

// copyFile 复制单个文件
func copyFile(src, dest string) error {
	sourceFile, err := os.Open(src)
	if err != nil {
		return err
	}
	defer sourceFile.Close()

	// 确保目标目录存在
	destDir := filepath.Dir(dest)
	if err := os.MkdirAll(destDir, 0755); err != nil {
		return err
	}

	destFile, err := os.Create(dest)
	if err != nil {
		return err
	}
	defer destFile.Close()

	_, err = io.Copy(destFile, sourceFile)
	return err
}
