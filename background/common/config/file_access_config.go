package config

// FileAccessConfig 文件访问配置
type FileAccessConfig struct {
	// WriteWhitelist 写入路径白名单列表，支持绝对路径
	// 为空时仅允许写入工作空间目录
	WriteWhitelist []string `json:"writeWhitelist"`
}

// DefaultFileAccessConfig 返回默认的文件访问配置
func DefaultFileAccessConfig() FileAccessConfig {
	return FileAccessConfig{
		WriteWhitelist: []string{},
	}
}
