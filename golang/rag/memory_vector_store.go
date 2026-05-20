package rag

import (
	"fmt"
	"math"
	"sort"
	"sync"
)

// MemoryVectorStore 内存向量存储实现，用于开发和测试
type MemoryVectorStore struct {
	knowledges map[string]KnowledgeRecord
	slices     map[string]VectorRecord
	mu         sync.RWMutex
}

// NewMemoryVectorStore 创建内存向量存储
func NewMemoryVectorStore() *MemoryVectorStore {
	return &MemoryVectorStore{
		knowledges: make(map[string]KnowledgeRecord),
		slices:     make(map[string]VectorRecord),
	}
}

func (s *MemoryVectorStore) Init() error {
	return nil
}

func (s *MemoryVectorStore) InsertKnowledge(record KnowledgeRecord) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.knowledges[record.Id] = record
	return nil
}

func (s *MemoryVectorStore) DeleteKnowledge(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.knowledges, id)
	return nil
}

func (s *MemoryVectorStore) GetKnowledge(id string) (*KnowledgeRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if record, ok := s.knowledges[id]; ok {
		return &record, nil
	}
	return nil, nil
}

func (s *MemoryVectorStore) ListKnowledge(limit int) ([]KnowledgeRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var result []KnowledgeRecord
	for _, record := range s.knowledges {
		result = append(result, record)
		if limit > 0 && len(result) >= limit {
			break
		}
	}
	return result, nil
}

func (s *MemoryVectorStore) QueryKnowledges(ids []string) ([]KnowledgeRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var result []KnowledgeRecord
	for _, id := range ids {
		if record, ok := s.knowledges[id]; ok {
			result = append(result, record)
		}
	}
	return result, nil
}

func (s *MemoryVectorStore) InsertSlice(record VectorRecord) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.slices[record.Id] = record
	return nil
}

func (s *MemoryVectorStore) DeleteSlice(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.slices, id)
	return nil
}

func (s *MemoryVectorStore) DeleteSlicesByKnowledgeId(knowledgeId string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id, record := range s.slices {
		if record.KnowledgeId == knowledgeId {
			delete(s.slices, id)
		}
	}
	return nil
}

func (s *MemoryVectorStore) QuerySlicesByKnowledgeId(knowledgeId string, limit int) ([]VectorRecord, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var result []VectorRecord
	for _, record := range s.slices {
		if record.KnowledgeId == knowledgeId {
			result = append(result, record)
			if limit > 0 && len(result) >= limit {
				break
			}
		}
	}
	return result, nil
}

func (s *MemoryVectorStore) VectorSearch(vector []float64, topK int, knowledgeIds []string) ([]VectorSearchResult, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	knowledgeIdSet := make(map[string]bool)
	for _, id := range knowledgeIds {
		knowledgeIdSet[id] = true
	}

	var results []VectorSearchResult
	for _, record := range s.slices {
		if len(knowledgeIds) > 0 && !knowledgeIdSet[record.KnowledgeId] {
			continue
		}
		distance := computeL2Distance(vector, record.Vector)
		results = append(results, VectorSearchResult{
			Record:   record,
			Distance: distance,
		})
	}

	// 按距离排序
	sort.Slice(results, func(i, j int) bool {
		return results[i].Distance < results[j].Distance
	})

	if topK > 0 && len(results) > topK {
		results = results[:topK]
	}

	return results, nil
}

// computeL2Distance 计算 L2 距离
func computeL2Distance(a, b []float64) float64 {
	if len(a) != len(b) {
		return math.MaxFloat64
	}
	var sum float64
	for i := range a {
		diff := a[i] - b[i]
		sum += diff * diff
	}
	return math.Sqrt(sum)
}

func init() {
	_ = fmt.Sprintf // 确保 fmt 被导入
}
