package messages

// ICustomPageConfig 自定义页面配置项
type ICustomPageConfig struct {
	// 页面唯一标识
	Name string `json:"name"`
	// 页面标题
	Title string `json:"title,omitempty"`
	// 静态文件目录路径
	Dir string `json:"dir"`
	// URL 访问路径
	UrlPath string `json:"urlPath"`
}
