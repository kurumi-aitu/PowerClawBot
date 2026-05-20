package rag

// VectorRecord 向量记录
type VectorRecord struct {
	Id          string    `json:"id"`
	KnowledgeId string    `json:"knowledgeId"`
	Content     string    `json:"content"`
	ContentHash string    `json:"contentHash"`
	Vector      []float64 `json:"vector"`
	Tags        []string  `json:"tags"`
	CreatedAt   int64     `json:"createdAt"`
	UpdatedAt   int64     `json:"updatedAt"`
}

// VectorSearchResult 向量搜索结果
type VectorSearchResult struct {
	Record   VectorRecord `json:"record"`
	Distance float64      `json:"distance"`
}

// IVectorStore 向量存储接口，可替换为不同的向量数据库实现
type IVectorStore interface {
	// Init 初始化存储
	Init() error
	// InsertKnowledge 插入知识库记录
	InsertKnowledge(record KnowledgeRecord) error
	// DeleteKnowledge 删除知识库记录
	DeleteKnowledge(id string) error
	// GetKnowledge 获取知识库记录
	GetKnowledge(id string) (*KnowledgeRecord, error)
	// ListKnowledge 列出所有知识库记录
	ListKnowledge(limit int) ([]KnowledgeRecord, error)
	// QueryKnowledges 根据 ID 列表查询知识库
	QueryKnowledges(ids []string) ([]KnowledgeRecord, error)
	// InsertSlice 插入切片记录
	InsertSlice(record VectorRecord) error
	// DeleteSlice 删除切片记录
	DeleteSlice(id string) error
	// DeleteSlicesByKnowledgeId 删除指定知识库的所有切片
	DeleteSlicesByKnowledgeId(knowledgeId string) error
	// QuerySlicesByKnowledgeId 查询指定知识库的切片
	QuerySlicesByKnowledgeId(knowledgeId string, limit int) ([]VectorRecord, error)
	// VectorSearch 向量搜索
	VectorSearch(vector []float64, topK int, knowledgeIds []string) ([]VectorSearchResult, error)
}

// KnowledgeRecord 知识库记录
type KnowledgeRecord struct {
	Id           string `json:"id"`
	Name         string `json:"name"`
	Description  string `json:"description"`
	Tags         string `json:"tags"`
	CreatedAt    int64  `json:"createdAt"`
	UpdatedAt    int64  `json:"updatedAt"`
	DocumentUrl  string `json:"documentUrl"`
	DocumentType string `json:"documentType"`
	ContentHash  string `json:"contentHash"`
}
