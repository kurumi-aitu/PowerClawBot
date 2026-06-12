package utils

import (
	"crypto/rand"
	"encoding/hex"
)

// GeneratePreviewId 生成随机预览 ID
func GeneratePreviewId() (string, error) {
	bytes := make([]byte, 8)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	return hex.EncodeToString(bytes), nil
}
