package utils

import (
	"crypto/sha256"
	"fmt"
)

// ComputeHash 计算字符串的 SHA256 哈希值
func ComputeHash(content string) string {
	hash := sha256.Sum256([]byte(content))
	return fmt.Sprintf("%x", hash)
}
