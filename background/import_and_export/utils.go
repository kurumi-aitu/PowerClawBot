package import_and_export

import (
	"archive/zip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// CalculateSemanticSignature 计算语义签名
// 使用 SHA-256(name + config_json) 生成唯一签名
func CalculateSemanticSignature(name string, config interface{}) string {
	configBytes, err := json.Marshal(config)
	if err != nil {
		// 序列化失败时使用 name 作为 fallback
		return hashString(name)
	}

	data := name + string(configBytes)
	return hashString(data)
}

// CalculateFileChecksum 计算文件校验和
func CalculateFileChecksum(filePath string) (string, error) {
	file, err := os.Open(filePath)
	if err != nil {
		return "", fmt.Errorf("打开文件失败: %w", err)
	}
	defer file.Close()

	hasher := sha256.New()
	if _, err := io.Copy(hasher, file); err != nil {
		return "", fmt.Errorf("计算校验和失败: %w", err)
	}

	return "sha256:" + hex.EncodeToString(hasher.Sum(nil)), nil
}

// CalculateDirChecksum 计算目录校验和
// 遍历目录下所有文件，按文件名排序后计算组合哈希
func CalculateDirChecksum(dirPath string) (string, error) {
	hasher := sha256.New()

	// 收集所有文件路径
	var files []string
	err := filepath.Walk(dirPath, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		if !info.IsDir() {
			relPath, _ := filepath.Rel(dirPath, path)
			files = append(files, relPath)
		}
		return nil
	})
	if err != nil {
		return "", fmt.Errorf("遍历目录失败: %w", err)
	}

	// 按文件名排序，确保一致性
	sort.Strings(files)

	// 计算每个文件的哈希并组合
	for _, relPath := range files {
		fullPath := filepath.Join(dirPath, relPath)
		fileHash, err := CalculateFileChecksum(fullPath)
		if err != nil {
			continue
		}
		hasher.Write([]byte(relPath + ":" + fileHash))
	}

	return "sha256:" + hex.EncodeToString(hasher.Sum(nil)), nil
}

// hashString 对字符串进行 SHA-256 哈希
func hashString(data string) string {
	hasher := sha256.New()
	hasher.Write([]byte(data))
	return "sha256:" + hex.EncodeToString(hasher.Sum(nil))
}

// CopyDirectory 递归复制目录
func CopyDirectory(src, dest string) error {
	// 确保目标目录存在
	if err := os.MkdirAll(dest, 0755); err != nil {
		return err
	}

	// 遍历源目录
	return filepath.Walk(src, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}

		// 获取相对路径
		relPath, err := filepath.Rel(src, path)
		if err != nil {
			return err
		}

		// 构建目标路径
		targetPath := filepath.Join(dest, relPath)

		if info.IsDir() {
			return os.MkdirAll(targetPath, 0755)
		}

		// 复制文件
		return copyFile(path, targetPath)
	})
}

// copyFile 复制单个文件
func copyFile(src, dest string) error {
	sourceFile, err := os.Open(src)
	if err != nil {
		return err
	}
	defer sourceFile.Close()

	// 确保目标目录存在
	destDir := filepath.Dir(dest)
	if err := os.MkdirAll(destDir, 0755); err != nil {
		return err
	}

	destFile, err := os.Create(dest)
	if err != nil {
		return err
	}
	defer destFile.Close()

	_, err = io.Copy(destFile, sourceFile)
	return err
}

// HasSKILLFile 检查目录中是否存在 SKILL.md 文件（不区分大小写）
func HasSKILLFile(dirPath string) bool {
	entries, err := os.ReadDir(dirPath)
	if err != nil {
		return false
	}

	for _, entry := range entries {
		if !entry.IsDir() && strings.EqualFold(entry.Name(), "SKILL.md") {
			return true
		}
	}
	return false
}

// FindSKILLFile 查找目录中的 SKILL.md 文件（不区分大小写），返回实际文件名
func FindSKILLFile(dirPath string) (string, bool) {
	entries, err := os.ReadDir(dirPath)
	if err != nil {
		return "", false
	}

	for _, entry := range entries {
		if !entry.IsDir() && strings.EqualFold(entry.Name(), "SKILL.md") {
			return entry.Name(), true
		}
	}
	return "", false
}

// createZipFromDir 创建 ZIP 压缩包
func createZipFromDir(sourceDir, outputPath string) error {
	// 确保输出目录存在
	outputDir := filepath.Dir(outputPath)
	if err := os.MkdirAll(outputDir, 0755); err != nil {
		return err
	}

	// 创建输出文件
	outFile, err := os.Create(outputPath)
	if err != nil {
		return err
	}
	defer outFile.Close()

	// 创建 zip writer
	zipWriter := zip.NewWriter(outFile)
	defer zipWriter.Close()

	// 遍历源目录
	return filepath.Walk(sourceDir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}

		// 获取相对路径
		relPath, err := filepath.Rel(sourceDir, path)
		if err != nil {
			return err
		}

		// 跳过根目录
		if relPath == "." {
			return nil
		}

		// 创建 zip 文件头
		header, err := zip.FileInfoHeader(info)
		if err != nil {
			return err
		}
		header.Name = relPath

		if info.IsDir() {
			header.Name += "/"
			_, err := zipWriter.CreateHeader(header)
			return err
		}

		// 设置压缩方法
		header.Method = zip.Deflate

		// 创建 zip 文件
		writer, err := zipWriter.CreateHeader(header)
		if err != nil {
			return err
		}

		// 打开源文件
		file, err := os.Open(path)
		if err != nil {
			return err
		}
		defer file.Close()

		// 复制文件内容
		_, err = io.Copy(writer, file)
		return err
	})
}

// extractZipArchive 解压 ZIP 文件
func extractZipArchive(zipPath, targetDir string) error {
	// 确保目标目录存在
	if err := os.MkdirAll(targetDir, 0755); err != nil {
		return err
	}

	// 打开 zip 文件
	reader, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer reader.Close()

	for _, file := range reader.File {
		// 统一路径分隔符为正斜杠（兼容 Windows 和 Linux）
		name := strings.ReplaceAll(file.Name, `\`, `/`)

		// 构建目标路径
		targetPath := filepath.Join(targetDir, name)

		// 检查目录遍历攻击（Zip Slip）
		cleanTarget := filepath.Clean(targetPath)
		cleanBase := filepath.Clean(targetDir) + string(os.PathSeparator)
		if !strings.HasPrefix(cleanTarget, cleanBase) && cleanTarget != filepath.Clean(targetDir) {
			continue
		}

		if file.FileInfo().IsDir() {
			os.MkdirAll(targetPath, 0755)
			continue
		}

		// 确保父目录存在
		if err := os.MkdirAll(filepath.Dir(targetPath), 0755); err != nil {
			return err
		}

		// 打开 zip 中的文件
		rc, err := file.Open()
		if err != nil {
			return err
		}

		// 创建目标文件
		outFile, err := os.Create(targetPath)
		if err != nil {
			rc.Close()
			return err
		}

		// 复制内容
		_, err = io.Copy(outFile, rc)
		rc.Close()
		outFile.Close()
		if err != nil {
			return err
		}
	}

	return nil
}

// getHostName 获取主机名
func getHostName() string {
	name, err := os.Hostname()
	if err != nil {
		return "unknown"
	}
	return name
}

// SanitizeFileName 清理文件名，移除路径分隔符和非法字符
// 保留中文、字母、数字、下划线、短横线、点
func SanitizeFileName(name string) string {
	var result strings.Builder
	for _, r := range name {
		switch {
		case r == '/' || r == '\\' || r == ':' || r == '*' || r == '?' ||
			r == '"' || r == '<' || r == '>' || r == '|' || r == '\x00':
			// 跳过路径分隔符和文件系统非法字符
			continue
		default:
			result.WriteRune(r)
		}
	}
	sanitized := result.String()
	if sanitized == "" {
		sanitized = "unnamed"
	}
	return sanitized
}
