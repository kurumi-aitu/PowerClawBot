package errors

import "fmt"

// KnowledgeError 知识库操作基础错误类
type KnowledgeError struct {
	Message string
}

func (e *KnowledgeError) Error() string {
	return e.Message
}

// KnowledgeNotFoundError 知识库不存在错误
type KnowledgeNotFoundError struct {
	KnowledgeId string
}

func (e *KnowledgeNotFoundError) Error() string {
	return fmt.Sprintf("Knowledge not found: %s", e.KnowledgeId)
}

// InvalidKnowledgeError 知识库数据无效错误
type InvalidKnowledgeError struct {
	Message string
}

func (e *InvalidKnowledgeError) Error() string {
	return fmt.Sprintf("Invalid knowledge: %s", e.Message)
}

// EmbeddingError 向量化服务错误
type EmbeddingError struct {
	Message string
}

func (e *EmbeddingError) Error() string {
	return fmt.Sprintf("Embedding error: %s", e.Message)
}

// DatabaseError 数据库操作错误
type DatabaseError struct {
	Message string
}

func (e *DatabaseError) Error() string {
	return fmt.Sprintf("Database error: %s", e.Message)
}
