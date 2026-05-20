package utils

import (
	"encoding/json"
	"fmt"
)

type Predicate[T any] func(T) bool

// TruncateText 截断文本到指定长度
func TruncateText(text string, maxLen int) string {
	runes := []rune(text)
	if len(runes) <= maxLen {
		return text
	}
	return string(runes[:maxLen]) + "..."
}

// TruncateValue 截断任意值到指定字符长度（序列化为 JSON 后截断）
func TruncateValue(value interface{}, maxChars int) string {
	data, err := json.Marshal(value)
	if err != nil {
		return fmt.Sprintf("%v", value)
	}
	s := string(data)
	if len(s) <= maxChars {
		return s
	}
	return s[:maxChars] + "..."
}

// 删除第一个匹配的元素（保持顺序）
func RemoveElement[T comparable](slice []T, value T) []T {
	for i, v := range slice {
		if v == value {
			return append(slice[:i], slice[i+1:]...)
		}
	}
	return slice
}

func RemoveElementByPredicate[T any](slice []T, pred Predicate[T]) []T {
	for i, v := range slice {
		if pred(v) {
			return append(slice[:i], slice[i+1:]...)
		}
	}
	return slice
}
