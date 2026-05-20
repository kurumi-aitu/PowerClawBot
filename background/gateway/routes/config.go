package routes

import (
	"net/http"
	"power-claw-bot/common/config"
	"power-claw-bot/common/interfaces"
	"strings"

	"github.com/gin-gonic/gin"
)

// maskApiKey 对 API Key 进行脱敏处理，保留前4位和后4位，中间用 * 替换
func maskApiKey(apiKey string) string {
	if len(apiKey) <= 8 {
		return apiKey
	}
	start := apiKey[:4]
	end := apiKey[len(apiKey)-4:]
	masked := strings.Repeat("*", len(apiKey)-8)
	return start + masked + end
}

// maskConfigApiKeys 对配置中的所有 API Key 进行脱敏
func maskConfigApiKeys(cfg interfaces.IPowerClawConfig) gin.H {
	// 模型配置脱敏
	modelContexts := cfg.GetUseModelContext()
	maskedModels := make([]gin.H, 0, len(modelContexts))
	for _, m := range modelContexts {
		maskedKeys := make([]string, 0, len(m.APIKeys))
		for _, key := range m.APIKeys {
			maskedKeys = append(maskedKeys, maskApiKey(key))
		}
		maskedModels = append(maskedModels, gin.H{
			"id":          m.ID,
			"apiKeys":     maskedKeys,
			"temperature": m.Temperature,
			"tokenUsage":  m.TokenUsage,
			"isEnable":    m.IsEnable,
		})
	}

	// 知识检索配置脱敏
	ragConfig := cfg.GetKnowledgeRagConfig()
	maskedRagConfig := gin.H{
		"embeddingMode":       ragConfig.EmbeddingMode,
		"modelName":           ragConfig.ModelName,
		"openaiApiKey":        maskApiKey(ragConfig.OpenAIAPIKey),
		"topK":                ragConfig.TopK,
		"confidenceThreshold": ragConfig.ConfidenceThreshold,
		"chunkSize":           ragConfig.ChunkSize,
		"chunkOverlap":        ragConfig.ChunkOverlap,
		"uploadDir":           ragConfig.UploadDir,
		"executePath":         ragConfig.ExecutePath,
	}

	return gin.H{
		"knowledgeRagConfig":           maskedRagConfig,
		"systemRuntimeInfo":            cfg.GetSystemRuntimeInfo(),
		"useModelContext":              maskedModels,
		"version":                      cfg.GetVersion(),
		"contextCompactStrategyConfig": cfg.GetContextCompactStrategyConfig(),
		"toolCallConfig":               cfg.GetToolCallConfig(),
		"chatSettings":                 cfg.GetChatSettings(),
	}
}

// RegisterConfigRoutes 注册配置相关路由
func RegisterConfigRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	configRouter := router.Group("/config")
	{
		// 获取配置信息
		// GET /api/config
		configRouter.GET("", func(c *gin.Context) {
			cfg := getConfig()
			if cfg == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    maskConfigApiKeys(cfg),
			})
		})

		// 更新配置信息
		// PUT /api/config
		configRouter.PUT("", func(c *gin.Context) {
			cfg := getConfig()
			if cfg == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

			var req struct {
				KnowledgeRagConfig           *config.KnowledgeRagConfig           `json:"knowledgeRagConfig"`
				ContextCompactStrategyConfig *config.ContextCompactStrategyConfig `json:"contextCompactStrategyConfig"`
				ToolCallConfig               *config.ToolCallConfig               `json:"toolCallConfig"`
				ChatSettings                 *config.ChatSettings                 `json:"chatSettings"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 更新知识检索配置
			if req.KnowledgeRagConfig != nil {
				existing := cfg.GetKnowledgeRagConfig()
				// 如果传入的 API Key 是脱敏的（包含 *），保留原值
				if req.KnowledgeRagConfig.OpenAIAPIKey != "" && strings.Contains(req.KnowledgeRagConfig.OpenAIAPIKey, "*") {
					req.KnowledgeRagConfig.OpenAIAPIKey = existing.OpenAIAPIKey
				}
				cfg.SetKnowledgeRagConfig(*req.KnowledgeRagConfig)
			}

			// 更新上下文压缩策略配置
			if req.ContextCompactStrategyConfig != nil {
				cfg.SetContextCompactStrategyConfig(*req.ContextCompactStrategyConfig)
			}

			// 更新工具调用配置
			if req.ToolCallConfig != nil {
				cfg.SetToolCallConfig(*req.ToolCallConfig)
			}

			// 更新聊天设置配置
			if req.ChatSettings != nil {
				cfg.SetChatSettings(*req.ChatSettings)
			}

			// 保存配置
			if err := cfg.SaveConfig(); err != nil {
				if logger != nil {
					logger.Error("[ConfigRoute] Error saving config:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "Failed to save config",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "Config updated successfully",
				"data":    maskConfigApiKeys(cfg),
			})
		})
	}
}
