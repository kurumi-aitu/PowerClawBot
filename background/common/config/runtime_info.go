package config

// RuntimeInfo 运行时环境信息
type RuntimeInfo struct {
	// Host 主机名
	Host string `json:"host"`

	// Platform 操作系统平台
	Platform string `json:"platform"`

	// Arch CPU 架构
	Arch string `json:"arch"`
}
