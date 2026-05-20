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
	"strings"

	"github.com/gin-gonic/gin"
)

// RegisterSkillRoutes 注册技能相关路由
func RegisterSkillRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	skillRouter := router.Group("/skills")
	{
		// 获取所有技能列表
		skillRouter.GET("", func(c *gin.Context) {
			if logger != nil {
				logger.Info("[SkillsRoute] GET / - Getting all skills")
			}

			skillManager := serverids.GetSkillManager()
			if skillManager == nil {
				if logger != nil {
					logger.Error("[SkillsRoute] Skill manager is nil - service not registered or initialized")
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Skill manager service not available",
				})
				return
			}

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
		skillRouter.POST("/upload", func(c *gin.Context) {
			file, err := c.FormFile("file")
			if err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "No file uploaded",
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
					"error":   "Only .zip files are supported",
				})
				return
			}

			skillManager := serverids.GetSkillManager()
			if skillManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "技能管理器服务不可用",
				})
				return
			}

			// 获取配置获取临时目录
			config := serverids.GetPowerClawConfig()
			if config == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

			// 创建临时目录
			uploadDir := filepath.Join(config.GetRootDir(), ".tmp", "uploads")
			if err := os.MkdirAll(uploadDir, 0755); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to create upload directory",
				})
				return
			}

			// 保存上传的文件
			zipPath := filepath.Join(uploadDir, file.Filename)
			if err := c.SaveUploadedFile(file, zipPath); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to save uploaded file",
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
					"error":   "Failed to extract zip file: " + err.Error(),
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
					"error":   "Invalid skill package: skill.md not found",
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

			// 调用 addByDir 导入技能
			if logger != nil {
				logger.Info("[SkillsRoute] Calling skillManager.AddByDir with:", skillRootDir)
			}

			if err := skillManager.AddByDir(skillRootDir); err != nil {
				if logger != nil {
					logger.Error("[SkillsRoute] Failed to add skill:", err)
				}
				os.RemoveAll(extractDir)
				os.Remove(zipPath)
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to import skill: " + err.Error(),
				})
				return
			}

			if logger != nil {
				logger.Info("[SkillsRoute] skillManager.AddByDir completed successfully")
			}

			// 获取实际导入的技能名称
			skills := skillManager.GetSkills()
			var actualSkillName string
			if len(skills) > 0 {
				actualSkillName = skills[len(skills)-1].Name
			} else {
				actualSkillName = dirName
			}

			// 清理临时文件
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
		skillRouter.GET("/:name", func(c *gin.Context) {
			name := c.Param("name")
			skillManager := serverids.GetSkillManager()
			if skillManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "技能管理器服务不可用",
				})
				return
			}

			skill, err := skillManager.GetSkill(name)
			if err != nil || skill == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Skill not found",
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
		skillRouter.POST("/", func(c *gin.Context) {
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
					"error":   "Name, describe and prompt are required",
				})
				return
			}

			skillManager := serverids.GetSkillManager()
			if skillManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "技能管理器服务不可用",
				})
				return
			}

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
					"error":   "Failed to create skill",
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "Skill created successfully",
				"data":    createdSkill,
			})
		})

		// 更新技能
		skillRouter.PUT("/:name", func(c *gin.Context) {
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
			if skillManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "技能管理器服务不可用",
				})
				return
			}

			// 先读取现有的技能
			existingSkill, err := skillManager.GetSkill(name)
			if err != nil || existingSkill == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Skill not found",
				})
				return
			}

			// 合并更新数据，保持原有值如果没有提供新值
			updatedSkill := messages.Skill{
				Name:     name, // 名称不可修改
				Describe: existingSkill.Describe,
				Prompt:   existingSkill.Prompt,
				Global:   existingSkill.Global,
			}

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
					"error":   "Failed to update skill",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "Skill updated successfully",
				"data":    result,
			})
		})

		// 删除技能
		skillRouter.DELETE("/:name", func(c *gin.Context) {
			name := c.Param("name")
			skillManager := serverids.GetSkillManager()
			if skillManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "技能管理器服务不可用",
				})
				return
			}

			if err := skillManager.DeleteSkill(name); err != nil {
				if logger != nil {
					logger.Error("[SkillsRoute] Error deleting skill:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to delete skill",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "Skill deleted successfully",
				"data":    gin.H{"name": name},
			})
		})

		// 禁用/启用技能
		skillRouter.POST("/:name/disable", func(c *gin.Context) {
			name := c.Param("name")
			var req struct {
				Disabled bool `json:"disabled"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "disabled field must be a boolean",
				})
				return
			}

			skillManager := serverids.GetSkillManager()
			if skillManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "技能管理器服务不可用",
				})
				return
			}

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
					"error":   "Failed to toggle skill",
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

		// 检查文件路径是否安全（防止路径遍历攻击）
		if !strings.HasPrefix(fpath, filepath.Clean(destDir)+string(os.PathSeparator)) {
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
