package utils

import (
	"math"
	"power-claw-bot/common/messages"
	"unicode"
)

// EstimateTokens 估算文本的 Token 数量
// 中文 1:1，英文 4:1
func EstimateTokens(text string) int {
	chinese := 0
	for _, r := range text {
		if unicode.Is(unicode.Han, r) {
			chinese++
		}
	}
	nonChinese := len(text) - chinese
	return chinese + int(math.Ceil(float64(nonChinese)/4))
}

// EstimateTokensForMessages 估算消息列表的 Token 数量
// 每条消息额外加 4 token 格式开销
func EstimateTokensForMessages(msgs []messages.BaseMessage) int {
	total := 0
	for _, msg := range msgs {
		total += EstimateTokens(msg.Content)
		total += 4
	}
	return total
}
