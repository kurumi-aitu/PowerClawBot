package mate

// IKnowledgeMate 知识库接口
type IKnowledgeMate struct {
	// 知识库ID
	Id string `json:"id"`
	// 知识库名称
	Name string `json:"name"`
	// 知识库描述
	Description string `json:"description"`
	// 知识库标签
	Tags []string `json:"tags"`
	// 知识库创建时间
	CreatedAt int64 `json:"createdAt"`
	// 知识库更新时间
	UpdatedAt int64 `json:"updatedAt"`
	// 知识库文档URL
	DocumentUrl string `json:"documentUrl"`
	// 文档类型区分符
	// - 'url': documentUrl 是一个网页 URL
	// - 'file': documentUrl 是本地文件路径
	// - 'text': documentUrl 存储内联 Markdown 内容
	DocumentType string `json:"documentType"` // 'url' | 'file' | 'text'
	// 文件下载 URL 数组（仅当 documentType 为 'file' 时有值）
	FileDownloadUrls []string `json:"fileDownloadUrls,omitempty"`
}

// IKnowledgeMateSlice 知识库元数据切片接口
type IKnowledgeMateSlice struct {
	// 知识库元数据切片ID
	Id string `json:"id"`
	// 知识库ID
	KnowledgeId string `json:"knowledgeId"`
	// 知识库元数据切片内容
	Content string `json:"content"`
	// 知识库元数据切片创建时间
	CreatedAt int64 `json:"createdAt"`
	// 知识库元数据切片更新时间
	UpdatedAt int64 `json:"updatedAt"`
	// 知识库元数据切片标签
	Tags []string `json:"tags"`
	// 置信度
	Confidence float64 `json:"confidence"`
}


// 知识库组
type IKnowledgeGroup struct {
	// 知识库组ID
	Id string `json:"id"`
	// 知识库组名称
	Name string `json:"name"`
	// 知识库组描述
	Description string `json:"description"`
	// 知识库组标签
	Tags []string `json:"tags"`
	// 知识库组创建时间
	CreatedAt int64 `json:"createdAt"`
	// 知识库组更新时间
	UpdatedAt int64 `json:"updatedAt"`
	// 知识库组包含的知识库ID列表
	KnowledgeIds []string `json:"knowledgeIds"`
}	
