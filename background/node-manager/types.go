package nodemanager

// NodeVersion Node.js 版本信息
type NodeVersion struct {
	// Node.js 版本号
	Version string `json:"version"`
	// LTS 版本名称（非 LTS 时为 false）
	Lts interface{} `json:"lts"`
	// 发布日期
	Date string `json:"date"`
	// 下载文件列表
	Files []string `json:"files"`
	// 是否已安装
	Installed bool `json:"installed"`
	// Node.js 安装目录
	NodeDir string `json:"nodeDir,omitempty"`
	// Node.js 可执行文件路径
	Path string `json:"path,omitempty"`
	// npx 命令路径
	NpxPath string `json:"npxPath,omitempty"`
	// npm 命令路径
	NpmPath string `json:"npmPath,omitempty"`
}

// IsLTS 是否为 LTS 版本
func (v *NodeVersion) IsLTS() bool {
	if v.Lts == nil || v.Lts == false {
		return false
	}
	_, ok := v.Lts.(string)
	return ok
}

// NVMConfig Node.js 管理器配置
type NVMConfig struct {
	// Node.js 安装目录
	RootDir string `json:"rootDir,omitempty"`
	// Node.js 下载镜像地址
	BaseUrl string `json:"baseUrl,omitempty"`
}

// NodeVersionIndex Node.js 版本索引信息
type NodeVersionIndex struct {
	Version string      `json:"version"`
	Date    string      `json:"date"`
	Files   []string    `json:"files"`
	Lts     interface{} `json:"lts"`
}
