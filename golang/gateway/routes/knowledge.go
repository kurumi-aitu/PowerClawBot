package routes

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/mate"
	"power-claw-bot/gateway/utils"
	"strings"
	"time"

	serverids "power-claw-bot/common/serverIds"

	"github.com/gin-gonic/gin"
)

// getKnowledgeManager 获取知识库管理器
func getKnowledgeManager() interfaces.IKnowledgeManager {
	return serverids.GetKnowledgeManager()
}

// getUploadDir 获取上传目录
func getUploadDir() string {
	config := getConfig()
	if config != nil {
		ragConfig := config.GetKnowledgeRagConfig()
		if ragConfig.UploadDir != "" {
			return ragConfig.UploadDir
		}
		return filepath.Join(config.GetRootDir(), ".tmp", "uploads")
	}
	return filepath.Join(".", ".tmp", "uploads")
}

// buildFileDownloadUrls 构建文件下载 URL 列表
func buildFileDownloadUrls(knowledge mate.IKnowledgeMate) []string {
	urls := []string{}
	if knowledge.DocumentType == "file" && knowledge.DocumentUrl != "" {
		var metadata []struct {
			Name string `json:"name"`
			Path string `json:"path"`
		}
		if err := json.Unmarshal([]byte(knowledge.DocumentUrl), &metadata); err == nil {
			// 多文件情况
			for _, f := range metadata {
				urls = append(urls, fmt.Sprintf("/knowledge/%s/download/%s", knowledge.Id, urlEncode(f.Name)))
			}
		} else {
			// 单文件情况（旧格式）
			filename := filepath.Base(knowledge.DocumentUrl)
			urls = append(urls, fmt.Sprintf("/knowledge/%s/download/%s", knowledge.Id, urlEncode(filename)))
		}
	}
	return urls
}

// urlEncode URL 编码
func urlEncode(s string) string {
	return strings.ReplaceAll(s, " ", "%20")
}

// parseTags 解析 tags（FormData 中可能是 JSON 字符串）
func parseTags(tags interface{}) []string {
	switch v := tags.(type) {
	case []interface{}:
		result := make([]string, 0, len(v))
		for _, t := range v {
			if s, ok := t.(string); ok {
				result = append(result, s)
			}
		}
		return result
	case string:
		var result []string
		if err := json.Unmarshal([]byte(v), &result); err == nil {
			return result
		}
		return []string{}
	case []string:
		return v
	}
	return []string{}
}

// RegisterKnowledgeRoutes 注册知识库相关路由
func RegisterKnowledgeRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	knowledgeRouter := router.Group("/knowledge")
	{
		// 获取所有知识库列表
		// GET /api/knowledge?search=keyword
		knowledgeRouter.GET("", func(c *gin.Context) {
			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			knowledges, err := knowledgeManager.ListKnowledge()
			if err != nil {
				if logger != nil {
					logger.Error("[KnowledgeRoute] Error listing knowledge:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取知识库列表失败: " + err.Error(),
				})
				return
			}

			// 简单的关键词搜索
			searchQuery := c.Query("search")
			if searchQuery != "" {
				lowerQuery := strings.ToLower(searchQuery)
				filtered := make([]mate.IKnowledgeMate, 0)
				for _, k := range knowledges {
					if strings.Contains(strings.ToLower(k.Name), lowerQuery) ||
						strings.Contains(strings.ToLower(k.Description), lowerQuery) ||
						containsTag(k.Tags, lowerQuery) {
						filtered = append(filtered, k)
					}
				}
				knowledges = filtered
			}

			// 添加文件下载 URL
			result := make([]gin.H, 0, len(knowledges))
			for _, k := range knowledges {
				result = append(result, gin.H{
					"id":               k.Id,
					"name":             k.Name,
					"description":      k.Description,
					"tags":             k.Tags,
					"createdAt":        k.CreatedAt,
					"updatedAt":        k.UpdatedAt,
					"documentUrl":      k.DocumentUrl,
					"documentType":     k.DocumentType,
					"fileDownloadUrls": buildFileDownloadUrls(k),
				})
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    result,
			})
		})

		// 语义搜索知识库
		// GET /api/knowledge/search?q=query&knowledgeIds=id1,id2
		// 注意：必须放在 /:id 之前
		knowledgeRouter.GET("/search", func(c *gin.Context) {
			query := c.Query("q")
			if query == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "Query is required",
				})
				return
			}

			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			var knowledgeIds []string
			if idsParam := c.Query("knowledgeIds"); idsParam != "" {
				for _, id := range strings.Split(idsParam, ",") {
					if trimmed := strings.TrimSpace(id); trimmed != "" {
						knowledgeIds = append(knowledgeIds, trimmed)
					}
				}
			}

			results, err := knowledgeManager.QueryKnowledges(query, knowledgeIds)
			if err != nil {
				if logger != nil {
					logger.Error("[KnowledgeRoute] Error searching knowledge:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "搜索失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    results,
			})
		})

		// 导出知识库为 JSON
		// GET /api/knowledge/export?ids=id1,id2
		// 注意：必须放在 /:id 之前
		knowledgeRouter.GET("/export", func(c *gin.Context) {
			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			var knowledges []mate.IKnowledgeMate

			if idsParam := c.Query("ids"); idsParam != "" {
				ids := strings.Split(idsParam, ",")
				for _, id := range ids {
					trimmed := strings.TrimSpace(id)
					if trimmed == "" {
						continue
					}
					knowledge, err := knowledgeManager.GetKnowledge(trimmed)
					if err == nil && knowledge != nil {
						knowledges = append(knowledges, *knowledge)
					}
				}
			} else {
				var err error
				knowledges, err = knowledgeManager.ListKnowledge()
				if err != nil {
					if logger != nil {
						logger.Error("[KnowledgeRoute] Error exporting knowledge:", err)
					}
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "导出知识库失败",
					})
					return
				}
			}

			// 设置响应头为文件下载
			filename := fmt.Sprintf("knowledge-export-%d.json", time.Now().UnixMilli())
			c.Header("Content-Type", "application/json")
			c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
			c.JSON(http.StatusOK, knowledges)
		})

		// 获取单个知识库详情
		// GET /api/knowledge/:id
		knowledgeRouter.GET("/:id", func(c *gin.Context) {
			id := c.Param("id")
			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			knowledge, err := knowledgeManager.GetKnowledge(id)
			if err != nil || knowledge == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Knowledge not found",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data": gin.H{
					"id":               knowledge.Id,
					"name":             knowledge.Name,
					"description":      knowledge.Description,
					"tags":             knowledge.Tags,
					"createdAt":        knowledge.CreatedAt,
					"updatedAt":        knowledge.UpdatedAt,
					"documentUrl":      knowledge.DocumentUrl,
					"documentType":     knowledge.DocumentType,
					"fileDownloadUrls": buildFileDownloadUrls(*knowledge),
				},
			})
		})

		// 创建新知识库
		// POST /api/knowledge
		knowledgeRouter.POST("/", func(c *gin.Context) {
			var req struct {
				Name         string      `json:"name"`
				Description  string      `json:"description"`
				Tags         interface{} `json:"tags"`
				DocumentUrl  string      `json:"documentUrl"`
				DocumentType string      `json:"documentType"`
				Content      string      `json:"content"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if req.Name == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "Name is required",
				})
				return
			}

			if req.DocumentType != "url" && req.DocumentType != "file" && req.DocumentType != "text" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "documentType must be url, file, or text",
				})
				return
			}

			// 如果是 text 类型，需要提供 content
			if req.DocumentType == "text" && req.Content == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "Content is required when documentType is text",
				})
				return
			}

			// 如果是 url 类型，验证 URL
			if req.DocumentType == "url" && req.DocumentUrl != "" {
				if !utils.IsValidUrl(req.DocumentUrl) {
					c.JSON(http.StatusBadRequest, gin.H{
						"success": false,
						"error":   "Invalid URL format",
					})
					return
				}
			}

			documentUrl := req.DocumentUrl
			if req.DocumentType == "text" {
				documentUrl = req.Content
			}

			knowledgeData := mate.IKnowledgeMate{
				Name:         req.Name,
				Description:  req.Description,
				Tags:         parseTags(req.Tags),
				DocumentUrl:  documentUrl,
				DocumentType: req.DocumentType,
			}

			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			createdKnowledge, err := knowledgeManager.AddKnowledge(knowledgeData)
			if err != nil {
				if logger != nil {
					logger.Error("[KnowledgeRoute] Error creating knowledge:", err)
				}
				if strings.Contains(err.Error(), "already exists") {
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to create knowledge",
				})
				return
			}

			c.JSON(http.StatusCreated, gin.H{
				"success": true,
				"message": "Knowledge created successfully",
				"data":    createdKnowledge,
			})
		})

		// 更新知识库
		// PUT /api/knowledge/:id
		knowledgeRouter.PUT("/:id", func(c *gin.Context) {
			id := c.Param("id")
			var req struct {
				Name         string      `json:"name"`
				Description  string      `json:"description"`
				Tags         interface{} `json:"tags"`
				DocumentUrl  string      `json:"documentUrl"`
				DocumentType string      `json:"documentType"`
				Content      string      `json:"content"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			// 获取现有知识
			existing, err := knowledgeManager.GetKnowledge(id)
			if err != nil || existing == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Knowledge not found",
				})
				return
			}

			// 如果更新为 text 类型，需要提供 content
			documentUrl := req.DocumentUrl
			if req.DocumentType == "text" && req.Content != "" {
				documentUrl = req.Content
			}

			// 如果是 url 类型，验证 URL
			if req.DocumentType == "url" && documentUrl != "" {
				if !utils.IsValidUrl(documentUrl) {
					c.JSON(http.StatusBadRequest, gin.H{
						"success": false,
						"error":   "Invalid URL format",
					})
					return
				}
			}

			updateData := mate.IKnowledgeMate{
				Id: id,
			}
			if req.Name != "" {
				updateData.Name = req.Name
			}
			if req.Description != "" {
				updateData.Description = req.Description
			}
			if req.Tags != nil {
				updateData.Tags = parseTags(req.Tags)
			}
			if documentUrl != "" {
				updateData.DocumentUrl = documentUrl
			}
			if req.DocumentType != "" {
				updateData.DocumentType = req.DocumentType
			}

			updatedKnowledge, err := knowledgeManager.UpdateKnowledge(updateData)
			if err != nil {
				if logger != nil {
					logger.Error("[KnowledgeRoute] Error updating knowledge:", err)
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
					"error":   "Failed to update knowledge",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "Knowledge updated successfully",
				"data":    updatedKnowledge,
			})
		})

		// 删除知识库
		// DELETE /api/knowledge/:id
		knowledgeRouter.DELETE("/:id", func(c *gin.Context) {
			id := c.Param("id")
			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			// 检查知识是否存在
			existing, err := knowledgeManager.GetKnowledge(id)
			if err != nil || existing == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Knowledge not found",
				})
				return
			}

			// 如果是文件类型，尝试删除文件
			if existing.DocumentType == "file" && existing.DocumentUrl != "" {
				deleteKnowledgeFiles(*existing, logger)
			}

			if err := knowledgeManager.DeleteKnowledge(id); err != nil {
				if logger != nil {
					logger.Error("[KnowledgeRoute] Error deleting knowledge:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to delete knowledge",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "Knowledge deleted successfully",
			})
		})

		// 下载知识库文件
		// GET /api/knowledge/:id/download/:filename
		knowledgeRouter.GET("/:id/download/:filename", func(c *gin.Context) {
			id := c.Param("id")
			filename := c.Param("filename")

			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			knowledge, err := knowledgeManager.GetKnowledge(id)
			if err != nil || knowledge == nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "Knowledge not found",
				})
				return
			}

			if knowledge.DocumentType != "file" || knowledge.DocumentUrl == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "This knowledge does not have downloadable files",
				})
				return
			}

			uploadDirPath := getUploadDir()
			decodedFilename := filename
			var filePath string

			// 尝试解析 JSON 格式的文件元数据
			var metadata []struct {
				Name string `json:"name"`
				Path string `json:"path"`
			}
			if err := json.Unmarshal([]byte(knowledge.DocumentUrl), &metadata); err == nil {
				// 多文件情况
				for _, f := range metadata {
					if f.Name == decodedFilename {
						if filepath.IsAbs(f.Path) {
							filePath = f.Path
						} else {
							filePath = filepath.Join(uploadDirPath, f.Path)
						}
						break
					}
				}
			} else {
				// 单文件情况（旧格式）
				storedFilename := filepath.Base(knowledge.DocumentUrl)
				if storedFilename == decodedFilename {
					if filepath.IsAbs(knowledge.DocumentUrl) {
						filePath = knowledge.DocumentUrl
					} else {
						filePath = filepath.Join(uploadDirPath, knowledge.DocumentUrl)
					}
				}
			}

			if filePath == "" {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "File not found in knowledge",
				})
				return
			}

			// 检查文件是否存在
			if _, err := os.Stat(filePath); os.IsNotExist(err) {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "File not found on server",
				})
				return
			}

			c.File(filePath)
		})

		// 从 URL 或文件导入知识
		// POST /api/knowledge/import
		knowledgeRouter.POST("/import", func(c *gin.Context) {
			importType := c.PostForm("type")
			url := c.PostForm("url")
			name := c.PostForm("name")
			description := c.PostForm("description")
			tagsRaw := c.PostForm("tags")

			if importType != "url" && importType != "file" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "Type must be url or file",
				})
				return
			}

			if importType == "url" && url == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "URL is required for url type",
				})
				return
			}

			tags := parseTags(tagsRaw)

			knowledgeManager := getKnowledgeManager()
			if knowledgeManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "知识库管理器服务不可用",
				})
				return
			}

			if importType == "url" {
				// 验证 URL
				if !utils.IsValidUrl(url) {
					c.JSON(http.StatusBadRequest, gin.H{
						"success": false,
						"error":   "Invalid URL format",
					})
					return
				}

				if name == "" {
					// 从 URL 提取主机名作为名称
					name = extractHostname(url)
				}
				if description == "" {
					description = fmt.Sprintf("Imported from %s", url)
				}

				knowledgeData := mate.IKnowledgeMate{
					Name:         name,
					Description:  description,
					Tags:         tags,
					DocumentUrl:  url,
					DocumentType: "url",
				}

				createdKnowledge, err := knowledgeManager.AddKnowledge(knowledgeData)
				if err != nil {
					if logger != nil {
						logger.Error("[KnowledgeRoute] Error importing knowledge from URL:", err)
					}
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "Failed to import knowledge",
					})
					return
				}

				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"message": "Knowledge imported from URL successfully",
					"data":    createdKnowledge,
				})
			} else if importType == "file" {
				// 处理文件上传
				form, err := c.MultipartForm()
				if err != nil {
					c.JSON(http.StatusBadRequest, gin.H{
						"success": false,
						"error":   "File upload failed: " + err.Error(),
					})
					return
				}

				// 支持 'file'（单文件）和 'files'（多文件）两种字段名
				files := form.File["files"]
				if len(files) == 0 {
					files = form.File["file"]
				}

				if len(files) == 0 {
					c.JSON(http.StatusBadRequest, gin.H{
						"success": false,
						"error":   "At least one file is required",
					})
					return
				}

				if len(files) > 10 {
					c.JSON(http.StatusBadRequest, gin.H{
						"success": false,
						"error":   "Too many files (max 10)",
					})
					return
				}

				if logger != nil {
					logger.Info(fmt.Sprintf("[KnowledgeRoute] Processing %d file(s)", len(files)))
				}

				uploadDirPath := getUploadDir()
				// 确保上传目录存在
				os.MkdirAll(uploadDirPath, 0755)

				fileMetadata := make([]struct {
					Name string `json:"name"`
					Path string `json:"path"`
				}, 0, len(files))
				savedPaths := make([]string, 0, len(files))

				for _, file := range files {
					// 验证文件大小（10MB）
					if file.Size > 10*1024*1024 {
						// 清理已上传的文件
						cleanupFiles(savedPaths)
						c.JSON(http.StatusBadRequest, gin.H{
							"success": false,
							"error":   fmt.Sprintf("File %s exceeds 10MB limit", file.Filename),
						})
						return
					}

					// 验证文件类型
					if !utils.IsSupportedFile(file.Filename) {
						cleanupFiles(savedPaths)
						c.JSON(http.StatusBadRequest, gin.H{
							"success": false,
							"error":   fmt.Sprintf("Unsupported file type: %s", file.Filename),
						})
						return
					}

					// 生成唯一文件名
					ext := filepath.Ext(file.Filename)
					savedFilename := fmt.Sprintf("%d_%s%s", time.Now().UnixMilli(), randomString(8), ext)
					savedPath := filepath.Join(uploadDirPath, savedFilename)

					if err := c.SaveUploadedFile(file, savedPath); err != nil {
						cleanupFiles(savedPaths)
						c.JSON(http.StatusInternalServerError, gin.H{
							"success": false,
							"error":   "Failed to save file",
						})
						return
					}

					savedPaths = append(savedPaths, savedPath)
					fileMetadata = append(fileMetadata, struct {
						Name string `json:"name"`
						Path string `json:"path"`
					}{
						Name: file.Filename,
						Path: savedFilename,
					})
				}

				// 构建知识库数据
				firstFile := files[0]
				if name == "" {
					if len(files) == 1 {
						name = strings.TrimSuffix(firstFile.Filename, filepath.Ext(firstFile.Filename))
					} else {
						name = fmt.Sprintf("%d files imported", len(files))
					}
				}
				if description == "" {
					fileNames := make([]string, 0, len(files))
					for _, f := range files {
						fileNames = append(fileNames, f.Filename)
					}
					description = fmt.Sprintf("Imported %d file(s): %s", len(files), strings.Join(fileNames, ", "))
				}

				metadataJson, _ := json.Marshal(fileMetadata)

				knowledgeData := mate.IKnowledgeMate{
					Name:         name,
					Description:  description,
					Tags:         tags,
					DocumentUrl:  string(metadataJson),
					DocumentType: "file",
				}

				createdKnowledge, err := knowledgeManager.AddKnowledge(knowledgeData)
				if err != nil {
					// 清理已上传的文件
					cleanupFiles(savedPaths)
					if logger != nil {
						logger.Error("[KnowledgeRoute] Error importing knowledge from file:", err)
					}
					c.JSON(http.StatusInternalServerError, gin.H{
						"success": false,
						"error":   "Failed to import knowledge",
					})
					return
				}

				c.JSON(http.StatusOK, gin.H{
					"success": true,
					"message": fmt.Sprintf("Knowledge imported from %d file(s) successfully", len(files)),
					"data":    createdKnowledge,
				})
			}
		})
	}
}

// containsTag 检查标签列表中是否包含指定关键词
func containsTag(tags []string, keyword string) bool {
	for _, tag := range tags {
		if strings.Contains(strings.ToLower(tag), keyword) {
			return true
		}
	}
	return false
}

// extractHostname 从 URL 中提取主机名
func extractHostname(rawUrl string) string {
	parts := strings.SplitN(rawUrl, "://", 2)
	if len(parts) == 2 {
		host := strings.SplitN(parts[1], "/", 2)[0]
		return host
	}
	return rawUrl
}

// deleteKnowledgeFiles 删除知识库关联的文件
func deleteKnowledgeFiles(knowledge mate.IKnowledgeMate, logger interfaces.ILogger) {
	uploadDirPath := getUploadDir()

	var filesToDelete []string

	var metadata []struct {
		Name string `json:"name"`
		Path string `json:"path"`
	}
	if err := json.Unmarshal([]byte(knowledge.DocumentUrl), &metadata); err == nil {
		// 多文件情况
		for _, f := range metadata {
			if filepath.IsAbs(f.Path) {
				filesToDelete = append(filesToDelete, f.Path)
			} else {
				filesToDelete = append(filesToDelete, filepath.Join(uploadDirPath, f.Path))
			}
		}
	} else {
		// 单文件情况（旧格式）
		if filepath.IsAbs(knowledge.DocumentUrl) {
			filesToDelete = append(filesToDelete, knowledge.DocumentUrl)
		} else {
			filesToDelete = append(filesToDelete, filepath.Join(uploadDirPath, knowledge.DocumentUrl))
		}
	}

	for _, filePath := range filesToDelete {
		if err := os.Remove(filePath); err != nil {
			if logger != nil {
				logger.Warn(fmt.Sprintf("[KnowledgeRoute] Failed to delete file: %s, error: %v", filePath, err))
			}
		} else {
			if logger != nil {
				logger.Info(fmt.Sprintf("[KnowledgeRoute] Deleted file: %s", filePath))
			}
		}
	}
}

// cleanupFiles 清理已上传的文件
func cleanupFiles(paths []string) {
	for _, p := range paths {
		os.Remove(p)
	}
}
