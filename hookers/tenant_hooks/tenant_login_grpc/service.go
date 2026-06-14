package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	hookproto "power-claw-bot/hookers/proto"
)

// TenantHookServiceImpl 租户钩子 gRPC 服务实现
type TenantHookServiceImpl struct {
	config *Config
}

// NewTenantHookServiceImpl 创建服务实例
func NewTenantHookServiceImpl(cfg *Config) *TenantHookServiceImpl {
	return &TenantHookServiceImpl{config: cfg}
}

// tenantUserResp 租户平台用户信息响应
type tenantUserResp struct {
	Success bool            `json:"success"`
	Code    int             `json:"code"`
	Data    *tenantUserInfo `json:"data,omitempty"`
	Msg     string          `json:"msg,omitempty"`
}

// tenantUserInfo 租户平台返回的用户信息
type tenantUserInfo struct {
	Id       string `json:"id"`
	UserName string `json:"userName"`
	Avatar   string `json:"avatar,omitempty"`
}

// Authenticate 验证租户 token 并返回用户信息
func (s *TenantHookServiceImpl) Authenticate(ctx context.Context, req *hookproto.AuthenticateRequest) (*hookproto.AuthenticateResponse, error) {
	logger.Debug("[Authenticate] 开始处理认证请求")

	if req.Token == "" {
		logger.Warn("[Authenticate] token 为空")
		return &hookproto.AuthenticateResponse{
			Success: false,
			Error:   "token 不能为空",
		}, nil
	}

	if req.User == nil || req.User.TenantId == "" {
		logger.Warn("[Authenticate] TenantId 为空")
		return &hookproto.AuthenticateResponse{
			Success: false,
			Error:   "TenantId 不能为空",
		}, nil
	}

	// 调用租户平台 API 验证 token
	logger.Debug("[Authenticate] 调用租户平台验证 token")
	userInfo, err := s.authenticateWithTenantPlatform(req.Token, req.User.TenantId)
	if err != nil {
		logger.Error("[Authenticate] 认证失败: %v", err)
		return &hookproto.AuthenticateResponse{
			Success: false,
			Error:   fmt.Sprintf("认证失败: %v", err),
		}, nil
	}

	logger.Info("[Authenticate] 认证成功: userId=%s, userName=%s", userInfo.Id, userInfo.UserName)

	// 构建用户信息
	// 使用租户平台的用户 ID 作为用户名（因为租户平台没有用户名概念）
	// 如果有现有用户信息，保留原有用户名
	user := &hookproto.User{
		Id:        userInfo.Id,
		Username:  userInfo.UserName,
		Role:      "tenant",
		IsEnabled: true,
		TenantId:  req.User.TenantId,
	}

	logger.Debug("[Authenticate] 处理完成: userId=%s, username=%s", user.Id, user.Username)
	return &hookproto.AuthenticateResponse{
		Success: true,
		User:    user,
	}, nil
}

// authenticateWithTenantPlatform 调用租户平台 API 验证 token
func (s *TenantHookServiceImpl) authenticateWithTenantPlatform(token string, tenantId string) (*tenantUserInfo, error) {
	// 构建请求 URL
	reqUrl := fmt.Sprintf("%s/user/info", s.config.BaseUrl)
	logger.Debug("[authenticateWithTenantPlatform] 请求 URL: %s", reqUrl)

	req, err := http.NewRequest("GET", reqUrl, nil)
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %w", err)
	}

	// 添加 Server-Token 请求头
	req.Header.Set("Server-Token", token)
	req.Header.Set("Tenant-Id", tenantId)

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求失败: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %w", err)
	}

	logger.Debug("[authenticateWithTenantPlatform] 响应状态码: %d, body 长度: %d", resp.StatusCode, len(body))
	// log.Printf("响应体: %s", string(body))
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP 状态码 %d: %s", resp.StatusCode, string(body))
	}

	// 解析响应
	var userResp tenantUserResp
	if err := json.Unmarshal(body, &userResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w", err)
	}

	if !userResp.Success {
		return nil, fmt.Errorf("认证失败: %s", userResp.Msg)
	}

	if userResp.Data == nil {
		return nil, fmt.Errorf("响应数据为空")
	}

	return userResp.Data, nil
}
