package utils

import (
	"strings"
)

// IsAssistantCallFunctionError 判断是否是助手调用工具异常
func IsAssistantCallFunctionError(err error) bool {
	errorMessage := err.Error()
	if strings.Contains(errorMessage, "tool_call") {
		return true
	}
	return false
}
