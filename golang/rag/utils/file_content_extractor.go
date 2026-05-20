package utils

import (
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

// SupportedFileExtensions 支持的文件扩展名列表
var SupportedFileExtensions = []string{
	"txt", "md", "markdown", "pdf", "docx", "doc", "xls", "xlsx",
	"csv", "json", "xml", "html", "htm", "yaml", "yml", "toml",
}

// GetFileExtension 获取文件扩展名（不含点号，小写）
func GetFileExtension(filePath string) string {
	ext := strings.ToLower(filepath.Ext(filePath))
	return strings.TrimPrefix(ext, ".")
}

// DetectFileType 检测文件类型
func DetectFileType(filePath string) string {
	ext := GetFileExtension(filePath)
	if ext == "markdown" {
		return "md"
	}
	for _, supported := range SupportedFileExtensions {
		if ext == supported {
			return ext
		}
	}
	return "unknown"
}

// IsSupportedFileType 检查文件扩展名是否受支持
func IsSupportedFileType(filePath string) bool {
	ext := GetFileExtension(filePath)
	if ext == "markdown" {
		return true
	}
	for _, supported := range SupportedFileExtensions {
		if ext == supported {
			return true
		}
	}
	return false
}

// ExtractContentFromFile 从本地文件提取内容
func ExtractContentFromFile(filePath string) (string, error) {
	fileType := DetectFileType(filePath)
	return extractContentByType(filePath, fileType)
}

// ExtractContentFromUrl 从 URL 获取文件内容并提取文本
func ExtractContentFromUrl(url string, fileType string) (string, error) {
	resp, err := http.Get(url)
	if err != nil {
		return "", fmt.Errorf("HTTP 请求失败: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("HTTP %d: %s", resp.StatusCode, resp.Status)
	}

	if fileType == "" {
		contentType := resp.Header.Get("Content-Type")
		fileType = detectFileTypeFromMimeType(contentType)
		if fileType == "" {
			fileType = DetectFileType(url)
		}
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", fmt.Errorf("读取响应体失败: %w", err)
	}

	if fileType == "txt" || fileType == "md" || fileType == "unknown" {
		return string(body), nil
	}

	// 二进制文件暂不支持从 URL 解析
	return string(body), nil
}

// extractContentByType 根据文件类型提取内容
func extractContentByType(filePath string, fileType string) (string, error) {
	// 文本文件直接读取
	if fileType == "txt" || fileType == "md" {
		data, err := os.ReadFile(filePath)
		if err != nil {
			return "", err
		}
		return string(data), nil
	}

	// 其他文件类型读取为文本
	data, err := os.ReadFile(filePath)
	if err != nil {
		return "", err
	}

	switch fileType {
	case "pdf":
		// PDF 解析需要外部库，暂返回提示
		return "", fmt.Errorf("PDF 解析暂未实现，请使用文本格式")
	case "docx", "doc":
		return "", fmt.Errorf("DOC/DOCX 解析暂未实现，请转换为文本格式")
	case "xls", "xlsx":
		return "", fmt.Errorf("Excel 解析暂未实现，请转换为 CSV 格式")
	default:
		return string(data), nil
	}
}

// detectFileTypeFromMimeType 根据 MIME 类型检测文件类型
func detectFileTypeFromMimeType(mimeType string) string {
	mimeMap := map[string]string{
		"application/pdf":                      "pdf",
		"application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
		"application/msword":                   "doc",
		"application/vnd.ms-excel":             "xls",
		"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
		"text/plain":                           "txt",
		"text/markdown":                        "md",
		"text/x-markdown":                      "md",
	}

	baseMimeType := strings.Split(mimeType, ";")[0]
	baseMimeType = strings.TrimSpace(strings.ToLower(baseMimeType))
	if ft, ok := mimeMap[baseMimeType]; ok {
		return ft
	}
	return ""
}
