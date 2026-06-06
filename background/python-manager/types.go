package pythonmanager

// PythonVersion Python 版本信息
type PythonVersion struct {
	// 版本号
	Version string `json:"version"`
	// 是否为 LTS 版本
	IsLts bool `json:"isLts"`
	// 下载地址
	Url string `json:"url"`
}

// InstalledPython 已安装的 Python 版本信息
type InstalledPython struct {
	// 名称 (cpython, pypy 等)
	Name string `json:"name"`
	// 版本号
	Version string `json:"version"`
	// 安装路径
	Path string `json:"path"`
}

// UvConfig uv 配置
type UvConfig struct {
	// 根目录
	RootDir string `json:"rootDir"`
	// 下载地址
	BaseUrl string `json:"baseUrl,omitempty"`
	// PyPI 索引地址
	IndexUrl string `json:"indexUrl,omitempty"`
}
