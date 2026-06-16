package routes

import (
	"fmt"
	"net/http"

	"power-claw-bot/common/interfaces"
	"power-claw-bot/gateway/middleware"
	serverids "power-claw-bot/common/serverIds"

	"github.com/gin-gonic/gin"
)

// RegisterUserEnvsRoutes 注册用户环境变量相关路由
func RegisterUserEnvsRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
	envsRouter := router.Group("/user-envs")
	{
		// 获取当前用户的所有环境变量
		envsRouter.GET("", middleware.AuthenticateToken(), func(c *gin.Context) {
			user := middleware.GetAuthUser(c)
			if user == nil || user.UserId == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户未认证",
				})
				return
			}
			userID := user.UserId

			envsManager := serverids.GetUserEnvsManager()
			if envsManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "环境变量管理器未初始化",
				})
				return
			}

			envs, err := envsManager.GetEnvsByUserId(userID)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取环境变量失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    envs,
			})
		})

		// 添加或更新环境变量
		envsRouter.PUT("", middleware.AuthenticateToken(), func(c *gin.Context) {
			user := middleware.GetAuthUser(c)
			if user == nil || user.UserId == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户未认证",
				})
				return
			}
			userID := user.UserId

			var req struct {
				Key   string `json:"key" binding:"required"`
				Value string `json:"value" binding:"required"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			envsManager := serverids.GetUserEnvsManager()
			if envsManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "环境变量管理器未初始化",
				})
				return
			}

			if err := envsManager.AddEnvByUserId(userID, req.Key, req.Value); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "添加环境变量失败: " + err.Error(),
				})
				return
			}

			if logger != nil {
				logger.Info("[UserEnvsRoute] 用户 " + userID + " 添加环境变量: " + req.Key)
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "环境变量已添加/更新",
			})
		})

		// 批量添加或更新环境变量
		envsRouter.PUT("/batch", middleware.AuthenticateToken(), func(c *gin.Context) {
			user := middleware.GetAuthUser(c)
			if user == nil || user.UserId == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户未认证",
				})
				return
			}
			userID := user.UserId

			var req struct {
				Envs map[string]string `json:"envs" binding:"required"`
			}

			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "参数无效: " + err.Error(),
				})
				return
			}

			envsManager := serverids.GetUserEnvsManager()
			if envsManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "环境变量管理器未初始化",
				})
				return
			}

			successCount := 0
			var lastError error
			for key, value := range req.Envs {
				if err := envsManager.AddEnvByUserId(userID, key, value); err != nil {
					lastError = err
					continue
				}
				successCount++
			}

			if logger != nil {
				logger.Info("[UserEnvsRoute] 用户 " + userID + " 批量添加环境变量，成功 " + fmt.Sprintf("%d", successCount) + " 个")
			}

			if successCount == 0 && lastError != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "批量添加环境变量失败: " + lastError.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": fmt.Sprintf("成功添加/更新 %d 个环境变量", successCount),
			})
		})

		// 删除环境变量
		envsRouter.DELETE("/:key", middleware.AuthenticateToken(), func(c *gin.Context) {
			user := middleware.GetAuthUser(c)
			if user == nil || user.UserId == "" {
				c.JSON(http.StatusUnauthorized, gin.H{
					"success": false,
					"error":   "用户未认证",
				})
				return
			}
			userID := user.UserId

			key := c.Param("key")
			if key == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "环境变量 key 不能为空",
				})
				return
			}

			envsManager := serverids.GetUserEnvsManager()
			if envsManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "环境变量管理器未初始化",
				})
				return
			}

			if err := envsManager.DeleteEnvByUserId(userID, key); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "删除环境变量失败: " + err.Error(),
				})
				return
			}

			if logger != nil {
				logger.Info("[UserEnvsRoute] 用户 " + userID + " 删除环境变量: " + key)
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"message": "环境变量已删除",
			})
		})

		// 管理员接口：获取指定用户的环境变量
		envsRouter.GET("/admin/:userId", middleware.AuthenticateToken(), func(c *gin.Context) {
			// 检查管理员权限
			role := c.GetString("role")
			if role != "admin" {
				c.JSON(http.StatusForbidden, gin.H{
					"success": false,
					"error":   "需要管理员权限",
				})
				return
			}

			targetUserId := c.Param("userId")
			if targetUserId == "" {
				c.JSON(http.StatusBadRequest, gin.H{
					"success": false,
					"error":   "用户 ID 不能为空",
				})
				return
			}

			envsManager := serverids.GetUserEnvsManager()
			if envsManager == nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "环境变量管理器未初始化",
				})
				return
			}

			envs, err := envsManager.GetEnvsByUserId(targetUserId)
			if err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{
					"success": false,
					"error":   "获取环境变量失败: " + err.Error(),
				})
				return
			}

			c.JSON(http.StatusOK, gin.H{
				"success": true,
				"data":    envs,
			})
		})
	}
}
