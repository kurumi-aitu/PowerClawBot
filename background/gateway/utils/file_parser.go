package utils

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// 支持的文件扩展名列表
var supportedImportFileExtensions = []string{
	".txt", ".md", ".markdown", ".pdf", ".docx", ".doc", ".xls", ".xlsx",
}

// ParseTextFile 解析文本文件
func ParseTextFile(filePath string) (string, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return "", fmt.Errorf("读取文本文件失败: %w", err)
	}
	return string(data), nil
}

// ParseJsonFile 解析 JSON 文件（批量导入格式）
func ParseJsonFile(filePath string) ([]interface{}, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, fmt.Errorf("读取 JSON 文件失败: %w", err)
	}

	var result []interface{}
	if err := json.Unmarshal(data, &result); err != nil {
		return nil, fmt.Errorf("解析 JSON 文件失败: %w", err)
	}

	return result, nil
}

// ValidateFileSize 验证文件大小（默认最大 10MB）
func ValidateFileSize(filePath string, maxSizeMB int64) (bool, error) {
	if maxSizeMB == 0 {
		maxSizeMB = 10
	}

	info, err := os.Stat(filePath)
	if err != nil {
		return false, fmt.Errorf("获取文件信息失败: %w", err)
	}

	return info.Size() <= maxSizeMB*1024*1024, nil
}

// IsSupportedFile 检查文件扩展名是否支持
func IsSupportedFile(filename string) bool {
	ext := strings.ToLower(filepath.Ext(filename))
	for _, supported := range supportedImportFileExtensions {
		if ext == supported {
			return true
		}
	}
	// 额外支持 JSON 批量导入
	return ext == ".json"
}
