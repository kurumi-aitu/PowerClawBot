package promptutils

import (
	"encoding/json"
	"power-claw-bot/common/messages"
)

// legacyBaseMessage 兼容老版本消息格式（包含已删除的 callId/success 字段）
type legacyBaseMessage struct {
	messages.BaseMessage
	// 老版本 tool_result 消息独有的字段
	CallId  string `json:"callId"`
	Success bool   `json:"success"`
}

// ParseMessages 根据版本号解析消息列表
// MessageVersion == 0 为老版本，需将独立的 tool_result 消息迁移到前一条 Assistant 消息的 ToolResults 字段中
// MessageVersion != 0 为新版本，直接反序列化返回
func ParseMessages(raw json.RawMessage, messageVersion int32) ([]messages.BaseMessage, error) {
	if messageVersion != 0 {
		// 新版本：直接反序列化
		var result []messages.BaseMessage
		if err := json.Unmarshal(raw, &result); err != nil {
			return nil, err
		}
		return result, nil
	}

	// 老版本：使用兼容结构反序列化，并将 tool_result 消息合并到前一条 Assistant 消息的 ToolResults 中
	var legacyList []legacyBaseMessage
	if err := json.Unmarshal(raw, &legacyList); err != nil {
		return nil, err
	}

	result := make([]messages.BaseMessage, 0, len(legacyList))
	lastAssistantIdx := -1

	for _, legacy := range legacyList {
		switch legacy.Role {
		case "timer":
			// 老版本 timer 消息直接丢弃
		case "tool_result":
			// 合并到前一条 Assistant 消息的 ToolResults 中
			if lastAssistantIdx >= 0 {
				result[lastAssistantIdx].ToolResults = append(
					result[lastAssistantIdx].ToolResults,
					messages.ToolResultMessage{
						Content: legacy.Content,
						Success: legacy.Success,
						CallId:  legacy.CallId,
					},
				)
			}
		default:
			result = append(result, legacy.BaseMessage)
			if legacy.Role == "assistant" {
				lastAssistantIdx = len(result) - 1
			} else {
				// 非 assistant 消息出现时，重置索引防止跨轮次错误关联
				lastAssistantIdx = -1
			}
		}
	}

	return result, nil
}
