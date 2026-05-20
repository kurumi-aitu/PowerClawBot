package rag

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/config"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/mate"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/rag/errors"
	"power-claw-bot/rag/utils"
	"time"

	"github.com/firasdarwish/ore"
	"github.com/google/uuid"
)

// KnowledgeManager 知识库管理器，实现 IKnowledgeManager 接口
type KnowledgeManager struct {
	config        interfaces.IPowerClawConfig
	textEmbedding interfaces.ITextEmbedding
	logger        interfaces.ILogger
	vectorStore   IVectorStore
	textSplitter  *utils.RecursiveTextSplitter
	ragConfig     config.KnowledgeRagConfig
	initialized   bool
}

// NewKnowledgeManager 创建知识库管理器
func NewKnowledgeManager(vectorStore IVectorStore) *KnowledgeManager {
	cfg := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	embedding := serverids.GetTextEmbedding()

	ragConfig := cfg.GetKnowledgeRagConfig()
	chunkSize := ragConfig.ChunkSize
	if chunkSize <= 0 {
		chunkSize = 1000
	}
	chunkOverlap := ragConfig.ChunkOverlap
	if chunkOverlap <= 0 {
		chunkOverlap = 200
	}

	splitter, _ := utils.NewRecursiveTextSplitter(chunkSize, chunkOverlap, nil)

	return &KnowledgeManager{
		config:        cfg,
		textEmbedding: embedding,
		logger:        logger,
		vectorStore:   vectorStore,
		textSplitter:  splitter,
		ragConfig:     ragConfig,
	}
}

// Init 初始化知识库管理器
func (m *KnowledgeManager) Init() error {
	if m.initialized {
		return nil
	}
	if err := m.vectorStore.Init(); err != nil {
		return &errors.DatabaseError{Message: fmt.Sprintf("初始化数据库失败: %v", err)}
	}
	m.initialized = true
	return nil
}

// validateConfig 验证配置参数
func (m *KnowledgeManager) validateConfig() error {
	if m.ragConfig.TopK <= 0 {
		return &errors.InvalidKnowledgeError{Message: "topK must be greater than 0"}
	}
	if m.ragConfig.ConfidenceThreshold < 0 || m.ragConfig.ConfidenceThreshold > 1 {
		return &errors.InvalidKnowledgeError{Message: "confidenceThreshold must be between 0 and 1"}
	}
	if m.ragConfig.ChunkSize <= 0 {
		return &errors.InvalidKnowledgeError{Message: "chunkSize must be greater than 0"}
	}
	if m.ragConfig.ChunkOverlap < 0 {
		return &errors.InvalidKnowledgeError{Message: "chunkOverlap cannot be negative"}
	}
	return nil
}

// validateKnowledge 验证知识库数据
func (m *KnowledgeManager) validateKnowledge(knowledge *mate.IKnowledgeMate) error {
	if knowledge.Name == "" {
		return &errors.InvalidKnowledgeError{Message: "Name is required"}
	}
	if knowledge.DocumentUrl == "" {
		return &errors.InvalidKnowledgeError{Message: "Document URL is required"}
	}
	if knowledge.DocumentType != "url" && knowledge.DocumentType != "file" && knowledge.DocumentType != "text" {
		return &errors.InvalidKnowledgeError{Message: "documentType must be url, file, or text"}
	}
	return nil
}

// validateEmbedding 验证向量化服务是否可用
func (m *KnowledgeManager) validateEmbedding() error {
	if m.textEmbedding == nil {
		return &errors.EmbeddingError{Message: "Text embedding service is not available"}
	}
	return nil
}

// getDocumentContent 根据 documentType 获取文档内容
func (m *KnowledgeManager) getDocumentContent(knowledge *mate.IKnowledgeMate) (string, error) {
	switch knowledge.DocumentType {
	case "text":
		return knowledge.DocumentUrl, nil
	case "file":
		uploadDir := m.ragConfig.UploadDir
		var filePaths []string

		// 尝试解析 JSON 格式的文件元数据
		var metadata []struct {
			Path string `json:"path"`
		}
		if err := json.Unmarshal([]byte(knowledge.DocumentUrl), &metadata); err == nil {
			for _, file := range metadata {
				if filepath.IsAbs(file.Path) {
					filePaths = append(filePaths, file.Path)
				} else {
					filePaths = append(filePaths, filepath.Join(uploadDir, file.Path))
				}
			}
		} else {
			// 单文件情况
			if filepath.IsAbs(knowledge.DocumentUrl) {
				filePaths = append(filePaths, knowledge.DocumentUrl)
			} else {
				filePaths = append(filePaths, filepath.Join(uploadDir, knowledge.DocumentUrl))
			}
		}

		var contents []string
		for _, filePath := range filePaths {
			fileType := utils.DetectFileType(filePath)
			if fileType == "unknown" {
				fmt.Printf("警告: 不支持的文件类型 %s，尝试作为文本读取\n", filePath)
			}
			content, err := utils.ExtractContentFromFile(filePath)
			if err != nil {
				return "", &errors.InvalidKnowledgeError{Message: fmt.Sprintf("读取文件失败: %v", err)}
			}
			if content != "" {
				contents = append(contents, content)
			}
		}
		return joinStrings(contents, "\n\n"), nil
	case "url":
		content, err := utils.ExtractContentFromUrl(knowledge.DocumentUrl, "")
		if err != nil {
			return "", &errors.InvalidKnowledgeError{Message: fmt.Sprintf("获取 URL 内容失败: %v", err)}
		}
		return content, nil
	default:
		return "", &errors.InvalidKnowledgeError{Message: "Invalid documentType"}
	}
}

// ListKnowledge 列出知识库
func (m *KnowledgeManager) ListKnowledge() ([]mate.IKnowledgeMate, error) {
	if err := m.Init(); err != nil {
		return nil, err
	}

	records, err := m.vectorStore.ListKnowledge(1000)
	if err != nil {
		return nil, &errors.DatabaseError{Message: fmt.Sprintf("列出知识库失败: %v", err)}
	}

	var result []mate.IKnowledgeMate
	for _, record := range records {
		result = append(result, parseKnowledgeRecord(record))
	}
	return result, nil
}

// AddKnowledge 添加知识库
func (m *KnowledgeManager) AddKnowledge(knowledge mate.IKnowledgeMate) (*mate.IKnowledgeMate, error) {
	if err := m.Init(); err != nil {
		return nil, err
	}
	if err := m.validateKnowledge(&knowledge); err != nil {
		return nil, err
	}
	if err := m.validateEmbedding(); err != nil {
		return nil, err
	}

	if knowledge.Id == "" {
		knowledge.Id = uuid.New().String()
	}

	// 检查 ID 是否已存在
	existing, _ := m.vectorStore.GetKnowledge(knowledge.Id)
	if existing != nil {
		return nil, &errors.InvalidKnowledgeError{Message: fmt.Sprintf("Knowledge with ID %s already exists", knowledge.Id)}
	}

	// 获取文档内容
	documentContent, err := m.getDocumentContent(&knowledge)
	if err != nil {
		return nil, err
	}
	if documentContent == "" {
		return nil, &errors.InvalidKnowledgeError{Message: "Document content is empty"}
	}

	// 计算文档内容哈希
	contentHash := utils.ComputeHash(documentContent)

	// 切割文档
	chunks := m.textSplitter.SplitText(documentContent)
	if len(chunks) == 0 {
		return nil, &errors.InvalidKnowledgeError{Message: "Document splitting resulted in no chunks"}
	}

	// 生成向量
	vectors, err := m.textEmbedding.Embeds(chunks)
	if err != nil {
		return nil, &errors.EmbeddingError{Message: fmt.Sprintf("生成嵌入向量失败: %v", err)}
	}

	now := time.Now().UnixMilli()
	knowledge.CreatedAt = now
	knowledge.UpdatedAt = now

	// 插入知识库记录
	tagsJson, _ := json.Marshal(knowledge.Tags)
	knowledgeRecord := KnowledgeRecord{
		Id:           knowledge.Id,
		Name:         knowledge.Name,
		Description:  knowledge.Description,
		Tags:         string(tagsJson),
		CreatedAt:    knowledge.CreatedAt,
		UpdatedAt:    knowledge.UpdatedAt,
		DocumentUrl:  knowledge.DocumentUrl,
		DocumentType: knowledge.DocumentType,
		ContentHash:  contentHash,
	}

	if err := m.vectorStore.InsertKnowledge(knowledgeRecord); err != nil {
		return nil, &errors.DatabaseError{Message: fmt.Sprintf("插入知识库记录失败: %v", err)}
	}

	// 插入切片记录
	for i, chunk := range chunks {
		sliceRecord := VectorRecord{
			Id:          uuid.New().String(),
			KnowledgeId: knowledge.Id,
			Content:     chunk,
			ContentHash: utils.ComputeHash(chunk),
			Vector:      vectors[i],
			Tags:        knowledge.Tags,
			CreatedAt:   now,
			UpdatedAt:   now,
		}
		if err := m.vectorStore.InsertSlice(sliceRecord); err != nil {
			// 回滚
			_ = m.vectorStore.DeleteKnowledge(knowledge.Id)
			return nil, &errors.DatabaseError{Message: fmt.Sprintf("插入切片记录失败: %v", err)}
		}
	}

	return &knowledge, nil
}

// GetKnowledge 获取知识库
func (m *KnowledgeManager) GetKnowledge(knowledgeId string) (*mate.IKnowledgeMate, error) {
	if err := m.Init(); err != nil {
		return nil, err
	}
	if knowledgeId == "" {
		return nil, &errors.InvalidKnowledgeError{Message: "Knowledge ID is required"}
	}

	record, err := m.vectorStore.GetKnowledge(knowledgeId)
	if err != nil {
		return nil, &errors.DatabaseError{Message: fmt.Sprintf("获取知识库失败: %v", err)}
	}
	if record == nil {
		return nil, &errors.KnowledgeNotFoundError{KnowledgeId: knowledgeId}
	}

	result := parseKnowledgeRecord(*record)
	return &result, nil
}

// GetKnowledges 获取知识库列表
func (m *KnowledgeManager) GetKnowledges(knowledgeIds []string) ([]mate.IKnowledgeMate, error) {
	if err := m.Init(); err != nil {
		return nil, err
	}
	if len(knowledgeIds) == 0 {
		return nil, nil
	}

	records, err := m.vectorStore.QueryKnowledges(knowledgeIds)
	if err != nil {
		return nil, &errors.DatabaseError{Message: fmt.Sprintf("查询知识库失败: %v", err)}
	}

	var result []mate.IKnowledgeMate
	for _, record := range records {
		result = append(result, parseKnowledgeRecord(record))
	}
	return result, nil
}

// DeleteKnowledge 删除知识库
func (m *KnowledgeManager) DeleteKnowledge(knowledgeId string) error {
	if err := m.Init(); err != nil {
		return err
	}
	if knowledgeId == "" {
		return &errors.InvalidKnowledgeError{Message: "Knowledge ID is required"}
	}

	// 验证知识库是否存在
	_, err := m.GetKnowledge(knowledgeId)
	if err != nil {
		return err
	}

	// 删除切片
	if err := m.vectorStore.DeleteSlicesByKnowledgeId(knowledgeId); err != nil {
		return &errors.DatabaseError{Message: fmt.Sprintf("删除切片失败: %v", err)}
	}

	// 删除知识库
	if err := m.vectorStore.DeleteKnowledge(knowledgeId); err != nil {
		return &errors.DatabaseError{Message: fmt.Sprintf("删除知识库失败: %v", err)}
	}

	return nil
}

// UpdateKnowledge 更新知识库
func (m *KnowledgeManager) UpdateKnowledge(knowledge mate.IKnowledgeMate) (*mate.IKnowledgeMate, error) {
	if err := m.Init(); err != nil {
		return nil, err
	}
	if err := m.validateKnowledge(&knowledge); err != nil {
		return nil, err
	}
	if knowledge.Id == "" {
		return nil, &errors.InvalidKnowledgeError{Message: "Knowledge ID is required for update"}
	}

	// 获取现有记录
	existing, err := m.vectorStore.GetKnowledge(knowledge.Id)
	if err != nil || existing == nil {
		return nil, &errors.KnowledgeNotFoundError{KnowledgeId: knowledge.Id}
	}

	// 获取新文档内容
	newContent, err := m.getDocumentContent(&knowledge)
	if err != nil {
		return nil, err
	}
	if newContent == "" {
		return nil, &errors.InvalidKnowledgeError{Message: "Document content is empty"}
	}

	newContentHash := utils.ComputeHash(newContent)
	oldContentHash := existing.ContentHash

	knowledge.UpdatedAt = time.Now().UnixMilli()
	knowledge.CreatedAt = existing.CreatedAt

	// 如果内容未变，只更新元数据
	if newContentHash == oldContentHash {
		tagsJson, _ := json.Marshal(knowledge.Tags)
		updateRecord := KnowledgeRecord{
			Id:           knowledge.Id,
			Name:         knowledge.Name,
			Description:  knowledge.Description,
			Tags:         string(tagsJson),
			CreatedAt:    knowledge.CreatedAt,
			UpdatedAt:    knowledge.UpdatedAt,
			DocumentUrl:  knowledge.DocumentUrl,
			DocumentType: knowledge.DocumentType,
			ContentHash:  oldContentHash,
		}
		_ = m.vectorStore.DeleteKnowledge(knowledge.Id)
		if err := m.vectorStore.InsertKnowledge(updateRecord); err != nil {
			return nil, &errors.DatabaseError{Message: fmt.Sprintf("更新知识库元数据失败: %v", err)}
		}
		return &knowledge, nil
	}

	// 内容已变，执行智能差异更新
	if err := m.validateEmbedding(); err != nil {
		return nil, err
	}

	newChunks := m.textSplitter.SplitText(newContent)
	if len(newChunks) == 0 {
		return nil, &errors.InvalidKnowledgeError{Message: "Document splitting resulted in no chunks"}
	}

	// 计算新切片哈希
	newChunkHashes := make(map[string]string)
	for _, chunk := range newChunks {
		hash := utils.ComputeHash(chunk)
		newChunkHashes[hash] = chunk
	}

	// 获取现有切片
	existingSlices, _ := m.vectorStore.QuerySlicesByKnowledgeId(knowledge.Id, 10000)
	oldChunkHashes := make(map[string]bool)
	oldSlicesByHash := make(map[string]VectorRecord)
	for _, slice := range existingSlices {
		oldChunkHashes[slice.ContentHash] = true
		oldSlicesByHash[slice.ContentHash] = slice
	}

	// 删除过时切片
	for hash := range oldChunkHashes {
		if _, exists := newChunkHashes[hash]; !exists {
			if slice, ok := oldSlicesByHash[hash]; ok {
				_ = m.vectorStore.DeleteSlice(slice.Id)
			}
		}
	}

	// 添加新切片
	var chunksToAdd []string
	var hashesToAdd []string
	for hash, chunk := range newChunkHashes {
		if !oldChunkHashes[hash] {
			chunksToAdd = append(chunksToAdd, chunk)
			hashesToAdd = append(hashesToAdd, hash)
		}
	}

	if len(chunksToAdd) > 0 {
		vectors, err := m.textEmbedding.Embeds(chunksToAdd)
		if err != nil {
			return nil, &errors.EmbeddingError{Message: fmt.Sprintf("生成嵌入向量失败: %v", err)}
		}

		now := time.Now().UnixMilli()
		for i, chunk := range chunksToAdd {
			sliceRecord := VectorRecord{
				Id:          uuid.New().String(),
				KnowledgeId: knowledge.Id,
				Content:     chunk,
				ContentHash: hashesToAdd[i],
				Vector:      vectors[i],
				Tags:        knowledge.Tags,
				CreatedAt:   now,
				UpdatedAt:   now,
			}
			if err := m.vectorStore.InsertSlice(sliceRecord); err != nil {
				return nil, &errors.DatabaseError{Message: fmt.Sprintf("插入新切片失败: %v", err)}
			}
		}
	}

	// 更新知识库元数据
	tagsJson, _ := json.Marshal(knowledge.Tags)
	updateRecord := KnowledgeRecord{
		Id:           knowledge.Id,
		Name:         knowledge.Name,
		Description:  knowledge.Description,
		Tags:         string(tagsJson),
		CreatedAt:    knowledge.CreatedAt,
		UpdatedAt:    knowledge.UpdatedAt,
		DocumentUrl:  knowledge.DocumentUrl,
		DocumentType: knowledge.DocumentType,
		ContentHash:  newContentHash,
	}
	_ = m.vectorStore.DeleteKnowledge(knowledge.Id)
	if err := m.vectorStore.InsertKnowledge(updateRecord); err != nil {
		return nil, &errors.DatabaseError{Message: fmt.Sprintf("更新知识库记录失败: %v", err)}
	}

	return &knowledge, nil
}

// QueryKnowledges 查询知识库
func (m *KnowledgeManager) QueryKnowledges(query string, knowledgeIds []string) ([]mate.IKnowledgeMateSlice, error) {
	if err := m.Init(); err != nil {
		return nil, err
	}
	if query == "" {
		return nil, nil
	}
	if err := m.validateEmbedding(); err != nil {
		return nil, err
	}

	// 生成查询向量
	queryVector, err := m.textEmbedding.Embed(query)
	if err != nil {
		return nil, &errors.EmbeddingError{Message: fmt.Sprintf("生成查询嵌入向量失败: %v", err)}
	}

	topK := m.ragConfig.TopK
	if topK <= 0 {
		topK = 5
	}

	results, err := m.vectorStore.VectorSearch(queryVector, topK, knowledgeIds)
	if err != nil {
		return nil, &errors.DatabaseError{Message: fmt.Sprintf("查询知识库失败: %v", err)}
	}

	var slices []mate.IKnowledgeMateSlice
	for _, result := range results {
		confidence := 1.0 / (1.0 + result.Distance)
		if confidence < m.ragConfig.ConfidenceThreshold {
			continue
		}
		slices = append(slices, mate.IKnowledgeMateSlice{
			Id:          result.Record.Id,
			KnowledgeId: result.Record.KnowledgeId,
			Content:     result.Record.Content,
			CreatedAt:   result.Record.CreatedAt,
			UpdatedAt:   result.Record.UpdatedAt,
			Tags:        result.Record.Tags,
			Confidence:  confidence,
		})
	}

	return slices, nil
}

// parseKnowledgeRecord 将数据库记录转换为 IKnowledgeMate
func parseKnowledgeRecord(record KnowledgeRecord) mate.IKnowledgeMate {
	var tags []string
	_ = json.Unmarshal([]byte(record.Tags), &tags)
	return mate.IKnowledgeMate{
		Id:           record.Id,
		Name:         record.Name,
		Description:  record.Description,
		Tags:         tags,
		CreatedAt:    record.CreatedAt,
		UpdatedAt:    record.UpdatedAt,
		DocumentUrl:  record.DocumentUrl,
		DocumentType: record.DocumentType,
	}
}

// joinStrings 连接字符串
func joinStrings(strs []string, sep string) string {
	if len(strs) == 0 {
		return ""
	}
	result := strs[0]
	for _, s := range strs[1:] {
		result += sep + s
	}
	return result
}

// Register 将 KnowledgeManager 注册为 ore 容器中的单例
func Register() {
	ore.RegisterFunc[interfaces.IKnowledgeManager](ore.Singleton, func(ctx context.Context) (interfaces.IKnowledgeManager, context.Context) {
		store := NewMemoryVectorStore()
		return NewKnowledgeManager(store), ctx
	})
}

// 确保 os 包被使用（filepath 需要）
var _ = os.Getwd
