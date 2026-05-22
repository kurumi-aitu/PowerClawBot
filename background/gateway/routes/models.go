package routes

import (
	"fmt"
	"net/http"
	"power-claw-bot/common/config"
	"power-claw-bot/common/interfaces"
	"strings"

	"github.com/gin-gonic/gin"

)

// RegisterModelRoutes 注册模型相关路由
func RegisterModelRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	modelRouter := router.Group("/models")
	{
		// 获取所有支持的模型列表
		modelRouter.GET("", func(c *gin.Context) {
			models := config.GetAllStaticModelInfos()
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    models,
			})
		})

		// 获取当前使用的模型配置（API Key 脱敏）
		modelRouter.GET("/context", func(c *gin.Context) {
			cfg := getConfig()
			if cfg == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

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

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    maskedModels,
			})
		})

		// 新增单个模型配置
		// POST /api/models/context
		modelRouter.POST("/context", func(c *gin.Context) {
			var modelCtx config.UseModelContext
			if err := c.ShouldBindJSON(&modelCtx); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if modelCtx.ID == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "id 为必填项",
				})
				return
			}

			cfg := getConfig()
			if cfg == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

			// 清空 APIKeys，需通过专用接口添加
			modelCtx.APIKeys = nil

			if err := cfg.AddModelContext(modelCtx); err != nil {
				c.JSON(http.StatusConflict, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			if err := cfg.SaveConfig(); err != nil {
				logger.Error("[ModelsRoute] 保存配置失败:", err)
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存配置失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "模型配置添加成功",
				"data":    modelCtx,
			})
		})

		// 更新单个模型配置（不更新 APIKeys，APIKeys 通过专用接口管理）
		// PUT /api/models/context/:id
		modelRouter.PUT("/context/:id", func(c *gin.Context) {
			modelId := c.Param("id")

			var modelCtx config.UseModelContext
			if err := c.ShouldBindJSON(&modelCtx); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 以路径参数为准
			modelCtx.ID = modelId

			cfg := getConfig()
			if cfg == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

			if err := cfg.UpdateModelContextWithoutApiKeys(modelCtx); err != nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			if err := cfg.SaveConfig(); err != nil {
				logger.Error("[ModelsRoute] 保存配置失败:", err)
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存配置失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "模型配置更新成功",
			})
		})

		// 删除单个模型配置
		// DELETE /api/models/context/:id
		modelRouter.DELETE("/context/:id", func(c *gin.Context) {
			modelId := c.Param("id")

			cfg := getConfig()
			if cfg == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

			if err := cfg.RemoveModelContext(modelId); err != nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			if err := cfg.SaveConfig(); err != nil {
				logger.Error("[ModelsRoute] 保存配置失败:", err)
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存配置失败",
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "模型配置删除成功",
			})
		})

		// 为指定模型添加 API Key
		// POST /api/models/context/:id/apikeys
		modelRouter.POST("/context/:id/apikeys", func(c *gin.Context) {
			modelId := c.Param("id")

			var req struct {
				ApiKey string `json:"apiKey" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if req.ApiKey == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "apiKey 不能为空",
				})
				return
			}

			cfg := getConfig()
			if cfg == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

			if err := cfg.AddApiKey(modelId, req.ApiKey); err != nil {
				if strings.Contains(err.Error(), "已存在") {
					c.JSON(http.StatusConflict, gin.H{
						"success": false,
						"error":   err.Error(),
					})
					return
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			if err := cfg.SaveConfig(); err != nil {
				if logger != nil {
					logger.Error("[ModelsRoute] 保存配置失败:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存配置失败",
				})
				return
			}

			if logger != nil {
				logger.Info(fmt.Sprintf("[ModelsRoute] 为模型 %s 添加了 API Key", modelId))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "API Key 添加成功",
			})
		})

		// 删除指定模型的 API Key
		// DELETE /api/models/context/:id/apikeys
		modelRouter.DELETE("/context/:id/apikeys", func(c *gin.Context) {
			modelId := c.Param("id")

			var req struct {
				ApiKey string `json:"apiKey" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			if req.ApiKey == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "apiKey 不能为空",
				})
				return
			}

			cfg := getConfig()
			if cfg == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "配置服务不可用",
				})
				return
			}

			if err := cfg.RemoveApiKey(modelId, req.ApiKey); err != nil {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   err.Error(),
				})
				return
			}

			if err := cfg.SaveConfig(); err != nil {
				if logger != nil {
					logger.Error("[ModelsRoute] 保存配置失败:", err)
				}
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "保存配置失败",
				})
				return
			}

			if logger != nil {
				logger.Info(fmt.Sprintf("[ModelsRoute] 从模型 %s 删除了 API Key", modelId))
			}
			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "API Key 删除成功",
			})
		})

		// 新增自定义模型
		modelRouter.POST("", func(c *gin.Context) {
			var modelInfo config.ModelInfo
			if err := c.ShouldBindJSON(&modelInfo); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			// 验证必填字段
			if modelInfo.ID == "" || modelInfo.CompanyName == "" || modelInfo.Vendor == "" ||
				modelInfo.ModelName == "" || modelInfo.BaseURL == "" ||
				len(modelInfo.Supports) == 0 || modelInfo.MaxContextTokenLength == 0 {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "缺少必填字段：id, companyName, vendor, modelName, baseUrl, supports, maxContextTokenLength",
				})
				return
			}

			// 添加模型
			config.AddCustomModel(modelInfo)

			// 保存到文件
			cfg := getConfig()
			if cfg != nil {
				cfg.SaveCustomModels()
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "模型添加成功",
				"data":    modelInfo,
			})
		})

		// 更新模型信息
		modelRouter.PUT("/:id", func(c *gin.Context) {
			modelId := c.Param("id")
			var updates config.ModelInfo
			if err := c.ShouldBindJSON(&updates); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			success := config.UpdateModelInfo(modelId, func(m *config.ModelInfo) {
				if updates.CompanyName != "" {
					m.CompanyName = updates.CompanyName
				}
				if updates.Vendor != "" {
					m.Vendor = updates.Vendor
				}
				if updates.ModelName != "" {
					m.ModelName = updates.ModelName
				}
				if updates.Description != "" {
					m.Description = updates.Description
				}
				if updates.BaseURL != "" {
					m.BaseURL = updates.BaseURL
				}
				if len(updates.Supports) > 0 {
					m.Supports = updates.Supports
				}
				m.Reasoning = updates.Reasoning
				if updates.MaxContextTokenLength > 0 {
					m.MaxContextTokenLength = updates.MaxContextTokenLength
				}
			})

			if !success {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "模型不存在",
				})
				return
			}

			// 保存到文件
			cfg := getConfig()
			if cfg != nil {
				cfg.SaveCustomModels()
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "模型更新成功",
				"data":    config.GetStaticModelInfo(modelId),
			})
		})

		// 删除自定义模型（不允许删除内置模型）
		modelRouter.DELETE("/:id", func(c *gin.Context) {
			modelId := c.Param("id")

			// 检查是否为内置模型
			if config.IsBuiltinModel(modelId) {
				c.JSON(http.StatusForbidden, gin.H{
					"success": false,
					"error":   "不能删除内置模型",
				})
				return
			}

			// 删除模型
			success := config.RemoveCustomModel(modelId)
			if !success {
				c.JSON(http.StatusNotFound, gin.H{
					"success": false,
					"error":   "模型不存在",
				})
				return
			}

			// 保存到文件
			cfg := getConfig()
			if cfg != nil {
				cfg.SaveCustomModels()
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "模型删除成功",
			})
		})
	}
}
