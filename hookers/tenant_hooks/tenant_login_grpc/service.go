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
	TenantId string `json:"tenantId,omitempty"`
}

// adminAuthResp 管理员认证响应
type adminAuthResp struct {
	Code    int            `json:"code"`
	Success bool           `json:"success"`
	Data    *adminUserInfo `json:"data,omitempty"`
	Msg     string         `json:"msg,omitempty"`
}

// adminUserInfo 管理员认证返回的用户信息
type adminUserInfo struct {
	Id       string `json:"id"`
	Account  string `json:"account"`
	Name     string `json:"name"`
	TenantId string `json:"tenantId"`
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

	if req.User == nil {
		logger.Warn("[Authenticate] 用户信息为空")
		return &hookproto.AuthenticateResponse{
			Success: false,
			Error:   "用户不能为空",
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

	// 确定 tenantId：优先使用请求中的，其次使用响应中的
	tenantId := req.User.TenantId
	if tenantId == "" && userInfo.TenantId != "" {
		tenantId = userInfo.TenantId
	}

	// 构建用户信息
	user := &hookproto.User{
		Id:        userInfo.Id,
		Username:  fmt.Sprintf("%s_%s", userInfo.UserName, tenantId),
		Role:      "tenant",
		IsEnabled: true,
		TenantId:  tenantId,
	}

	logger.Debug("[Authenticate] 处理完成: userId=%s, username=%s", user.Id, user.Username)
	return &hookproto.AuthenticateResponse{
		Success: true,
		User:    user,
	}, nil
}

// authenticateWithTenantPlatform 调用租户平台 API 验证 token
// 优先尝试管理员认证流程，失败后再尝试租户认证流程
func (s *TenantHookServiceImpl) authenticateWithTenantPlatform(token string, tenantId string) (*tenantUserInfo, error) {
	// 优先尝试管理员认证流程
	logger.Debug("[authenticateWithTenantPlatform] 尝试管理员认证流程")
	adminInfo, adminErr := s.authenticateWithAdmin(token)
	if adminErr == nil {
		logger.Debug("[authenticateWithTenantPlatform] 管理员认证成功")
		return adminInfo, nil
	}
	logger.Debug("[authenticateWithTenantPlatform] 管理员认证失败: %v, 尝试租户认证流程", adminErr)

	// 管理员认证失败，尝试租户认证流程
	if tenantId == "" {
		return nil, fmt.Errorf("管理员认证失败且 tenantId 为空，无法进行租户认证: %w", adminErr)
	}
	tenantInfo, tenantErr := s.authenticateWithTenant(token, tenantId)
	if tenantErr != nil {
		return nil, fmt.Errorf("认证失败，管理员认证错误: %w, 租户认证错误: %w", adminErr, tenantErr)
	}
	return tenantInfo, nil
}

// authenticateWithTenant 租户认证流程（需要 Tenant-Id）
func (s *TenantHookServiceImpl) authenticateWithTenant(token string, tenantId string) (*tenantUserInfo, error) {
	// 构建请求 URL
	reqUrl := s.config.TenantAuthUrl
	logger.Debug("[authenticateWithTenant] 请求 URL: %s", reqUrl)

	req, err := http.NewRequest("GET", reqUrl, nil)
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %w", err)
	}

	// 添加 Server-Token 和 Tenant-Id 请求头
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

	logger.Debug("[authenticateWithTenant] 响应状态码: %d, body 长度: %d", resp.StatusCode, len(body))
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP 状态码 %d: %s", resp.StatusCode, string(body))
	}

	// 解析响应
	var userResp tenantUserResp
	if err := json.Unmarshal(body, &userResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w", err)
	}

	if !userResp.Success {
		logger.Error("[authenticateWithTenant] 认证失败, 请求URL: %s, 请求头: Server-Token=%s, Tenant-Id=%s, 原始响应: %s", reqUrl, token, tenantId, string(body))
		return nil, fmt.Errorf("认证失败: %s", userResp.Msg)
	}

	if userResp.Data == nil {
		return nil, fmt.Errorf("响应数据为空")
	}

	return userResp.Data, nil
}

// authenticateWithAdmin 管理员认证流程（通过 Platform-Id）
func (s *TenantHookServiceImpl) authenticateWithAdmin(token string) (*tenantUserInfo, error) {
	// 构建请求 URL
	reqUrl := s.config.AdminAuthUrl
	logger.Debug("[authenticateWithAdmin] 请求 URL: %s", reqUrl)

	req, err := http.NewRequest("GET", reqUrl, nil)
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %w", err)
	}

	// 添加 Blade-Auth 和 Platform-Id 请求头
	req.Header.Set("Blade-Auth", fmt.Sprintf("Bearer %s", token))
	req.Header.Set("Platform-Id", s.config.PlatformId)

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

	logger.Debug("[authenticateWithAdmin] 响应状态码: %d, body 长度: %d", resp.StatusCode, len(body))
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP 状态码 %d: %s", resp.StatusCode, string(body))
	}

	// 解析响应
	var adminResp adminAuthResp
	if err := json.Unmarshal(body, &adminResp); err != nil {
		return nil, fmt.Errorf("解析响应失败: %w", err)
	}

	if !adminResp.Success {
		logger.Error("[authenticateWithAdmin] 认证失败, 请求URL: %s, 请求头: Blade-Auth=%s, Platform-Id=%s, 原始响应: %s", reqUrl, token, s.config.PlatformId, string(body))
		return nil, fmt.Errorf("认证失败: %s", adminResp.Msg)
	}

	if adminResp.Data == nil {
		return nil, fmt.Errorf("响应数据为空")
	}

	// 将管理员用户信息转换为租户用户信息格式
	return &tenantUserInfo{
		Id:       adminResp.Data.Id,
		UserName: adminResp.Data.Name,
		Avatar:   adminResp.Data.Avatar,
		TenantId: adminResp.Data.TenantId,
	}, nil
}
