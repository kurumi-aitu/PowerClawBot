package rag

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"time"

	"github.com/firasdarwish/ore"
)

// KnowledgeManager 知识库管理器，实现 IKnowledgeManager 接口
type KnowledgeManager struct {
	config    interfaces.IPowerClawConfig
	logger    interfaces.ILogger
	ragServer string
}

// NewKnowledgeManager 创建知识库管理器
func NewKnowledgeManager() *KnowledgeManager {
	cfg := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	ragConfig := cfg.GetKnowledgeRagConfig().PowerClawRagServer

	return &KnowledgeManager{
		config:    cfg,
		logger:    logger,
		ragServer: ragConfig.RagServerUrl,
	}
}

// ragQueryResponse RAG 服务器查询响应结构
type ragQueryResponse struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    struct {
		Answer     string        `json:"answer"`
		Details    []interface{} `json:"details"`
		References interface{}   `json:"references"`
		Errors     interface{}   `json:"errors"`
	} `json:"data"`
}

// ragGroupsResponse RAG 服务器知识库组列表响应结构
type ragGroupsResponse struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    struct {
		Total  int                      `json:"total"`
		Groups []interfaces.KnowledgeGroup `json:"groups"`
	} `json:"data"`
}

// Query 查询知识库
func (m *KnowledgeManager) Query(query string, knowledgeIds []string, userToken string) (*interfaces.KnowledgeQueryResult, error) {
	if query == "" {
		return &interfaces.KnowledgeQueryResult{
			Success: true,
			Content: "",
		}, nil
	}

	if len(knowledgeIds) == 0 {
		return &interfaces.KnowledgeQueryResult{
			Success: true,
			Content: "",
		}, nil
	}

	if userToken == "" {
		return nil, fmt.Errorf("用户 token 不能为空")
	}

	reqBody := map[string]interface{}{
		"query":     query,
		"group_ids": knowledgeIds,
		"mode":      "mix",
	}

	jsonData, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("序列化请求失败: %v", err)
	}

	url := fmt.Sprintf("%s/api/v1/groups/query", m.ragServer)
	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %v", err)
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", userToken))

	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求失败: %v", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %v", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("查询失败，状态码: %d, 响应: %s", resp.StatusCode, string(body))
	}

	var result ragQueryResponse
	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("解析响应失败: %v", err)
	}

	if result.Code != 200 {
		return nil, fmt.Errorf("查询失败，错误码: %d, 消息: %s", result.Code, result.Message)
	}

	return &interfaces.KnowledgeQueryResult{
		Success: true,
		Content: result.Data.Answer,
	}, nil
}

// ListGroups 列出知识库组
func (m *KnowledgeManager) ListGroups(userToken string) (*interfaces.ListKnowledgeGroupsResult, error) {
	if userToken == "" {
		return nil, fmt.Errorf("用户 token 不能为空")
	}

	url := fmt.Sprintf("%s/api/v1/groups", m.ragServer)
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return nil, fmt.Errorf("创建请求失败: %v", err)
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", fmt.Sprintf("Bearer %s", userToken))

	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("请求失败: %v", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("读取响应失败: %v", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("获取知识库组失败，状态码: %d, 响应: %s", resp.StatusCode, string(body))
	}

	var result ragGroupsResponse
	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("解析响应失败: %v", err)
	}

	if result.Code != 200 {
		return nil, fmt.Errorf("获取知识库组失败，错误码: %d, 消息: %s", result.Code, result.Message)
	}

	return &interfaces.ListKnowledgeGroupsResult{
		Groups: result.Data.Groups,
		Total:  result.Data.Total,
	}, nil
}

// Register 将 KnowledgeManager 注册为 ore 容器中的单例
func Register() {
	ore.RegisterFunc[interfaces.IKnowledgeManager](ore.Singleton, func(ctx context.Context) (interfaces.IKnowledgeManager, context.Context) {
		return NewKnowledgeManager(), ctx
	})
}
