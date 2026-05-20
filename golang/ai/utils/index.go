package utils

import (
	"fmt"
	"power-claw-bot/ai/datastructs"
	"power-claw-bot/common/config"
	"strings"
)

// FormatErrors 格式化错误信息列表
func FormatErrors(errors []datastructs.ErrorInfo, modelsToUse []config.UseModelContext) string {
	totalModels := len(modelsToUse)
	totalKeys := 0
	for _, m := range modelsToUse {
		totalKeys += len(m.APIKeys)
	}

	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("所有模型调用都失败了 - 共尝试了 %d 个模型, %d 个API Key\n\n", totalModels, totalKeys))
	sb.WriteString("错误详情:\n")

	// 按模型分组显示错误
	errorsByModel := make(map[string][]datastructs.ErrorInfo)
	for _, e := range errors {
		errorsByModel[e.ModelID] = append(errorsByModel[e.ModelID], e)
	}

	for modelID, modelErrors := range errorsByModel {
		sb.WriteString(fmt.Sprintf("\n模型 %s:\n", modelID))
		for _, e := range modelErrors {
			sb.WriteString(fmt.Sprintf("  - API Key %d: %s\n", e.KeyIndex, e.Error))
		}
	}

	return sb.String()
}
