package embed

import (
	"fmt"
	"strings"
	"unicode/utf8"
)

// ChunkSpliceConfig 文档切割配置
type ChunkSpliceConfig struct {
	// 每个块的最大字符数
	ChunkSize int
	// 块之间的重叠字符数
	ChunkOverlap int
	// 分隔符优先级列表（按优先级从高到低）
	Separators []string
}

// DefaultSeparators 默认分隔符（按优先级从高到低）
var DefaultSeparators = []string{
	"\n\n", // 段落分隔
	"\n",   // 行分隔
	"。",   // 中文句号
	"！",   // 中文感叹号
	"？",   // 中文问号
	".",    // 英文句号
	"!",    // 英文感叹号
	"?",    // 英文问号
	";",    // 分号
	"；",   // 中文分号
	",",    // 逗号
	"，",   // 中文逗号
	" ",    // 空格
	"",     // 字符级别切割（最后的选择）
}

// ChunkSplice 文档数据切割类
// 将长文本切割成指定大小的多个片段，支持重叠和智能分割
type ChunkSplice struct {
	chunkSize    int
	chunkOverlap int
	separators   []string
}

// NewChunkSplice 创建文档切割器
func NewChunkSplice(config ChunkSpliceConfig) (*ChunkSplice, error) {
	chunkSize := config.ChunkSize
	if chunkSize == 0 {
		chunkSize = 1000
	}
	chunkOverlap := config.ChunkOverlap
	if chunkOverlap == 0 && config.ChunkOverlap != 0 {
		chunkOverlap = config.ChunkOverlap
	}
	if chunkOverlap == 0 {
		chunkOverlap = 200
	}
	separators := config.Separators
	if len(separators) == 0 {
		separators = DefaultSeparators
	}

	if chunkSize <= 0 {
		return nil, fmt.Errorf("chunkSize 必须大于 0")
	}
	if chunkOverlap < 0 {
		return nil, fmt.Errorf("chunkOverlap 不能为负数")
	}
	if chunkOverlap >= chunkSize {
		return nil, fmt.Errorf("chunkOverlap 必须小于 chunkSize")
	}

	return &ChunkSplice{
		chunkSize:    chunkSize,
		chunkOverlap: chunkOverlap,
		separators:   separators,
	}, nil
}

// Split 切割文本
func (cs *ChunkSplice) Split(text string) []string {
	if text == "" || utf8.RuneCountInString(text) == 0 {
		return nil
	}
	if utf8.RuneCountInString(text) <= cs.chunkSize {
		return []string{text}
	}
	return cs.recursiveSplit(text, cs.separators)
}

// recursiveSplit 递归切割文本
func (cs *ChunkSplice) recursiveSplit(text string, separators []string) []string {
	var chunks []string

	// 如果没有分隔符了，直接按大小切割
	if len(separators) == 0 {
		return cs.splitBySize(text)
	}

	separator := separators[0]
	remainingSeparators := separators[1:]

	// 按当前分隔符切割
	var splits []string
	if separator != "" {
		splits = strings.Split(text, separator)
	} else {
		splits = []string{text}
	}

	currentChunk := ""
	for _, piece := range splits {
		var testChunk string
		if currentChunk != "" {
			testChunk = currentChunk + separator + piece
		} else {
			testChunk = piece
		}

		// 如果加上这一段后不超过大小限制
		if utf8.RuneCountInString(testChunk) <= cs.chunkSize {
			currentChunk = testChunk
		} else {
			// 保存当前块
			if currentChunk != "" {
				chunks = append(chunks, currentChunk)
			}

			// 如果单个 piece 超过大小限制，需要用更细粒度的分隔符切割
			if utf8.RuneCountInString(piece) > cs.chunkSize {
				subChunks := cs.recursiveSplit(piece, remainingSeparators)
				chunks = append(chunks, subChunks...)
				currentChunk = ""
			} else {
				currentChunk = piece
			}
		}
	}

	// 添加最后一个块
	if currentChunk != "" {
		chunks = append(chunks, currentChunk)
	}

	// 应用重叠
	return cs.applyOverlap(chunks)
}

// splitBySize 按大小强制切割文本（不考虑分隔符）
func (cs *ChunkSplice) splitBySize(text string) []string {
	var chunks []string
	runes := []rune(text)
	start := 0

	for start < len(runes) {
		end := start + cs.chunkSize
		if end > len(runes) {
			end = len(runes)
		}
		chunks = append(chunks, string(runes[start:end]))
		start = end - cs.chunkOverlap

		// 防止无限循环
		if start >= end {
			start = end
		}
	}

	return chunks
}

// applyOverlap 应用重叠策略
func (cs *ChunkSplice) applyOverlap(chunks []string) []string {
	if len(chunks) <= 1 || cs.chunkOverlap == 0 {
		return chunks
	}

	overlappedChunks := make([]string, 0, len(chunks))

	for i, chunk := range chunks {
		// 如果不是第一个块，添加前一个块的尾部作为重叠
		if i > 0 {
			prevChunk := chunks[i-1]
			prevRunes := []rune(prevChunk)
			overlapStart := len(prevRunes) - cs.chunkOverlap
			if overlapStart < 0 {
				overlapStart = 0
			}
			overlapText := string(prevRunes[overlapStart:])
			chunk = overlapText + chunk
		}
		overlappedChunks = append(overlappedChunks, chunk)
	}

	return overlappedChunks
}

// SplitBatch 批量切割多个文档
func (cs *ChunkSplice) SplitBatch(texts []string) [][]string {
	results := make([][]string, len(texts))
	for i, text := range texts {
		results[i] = cs.Split(text)
	}
	return results
}

// GetConfig 获取配置信息
func (cs *ChunkSplice) GetConfig() ChunkSpliceConfig {
	return ChunkSpliceConfig{
		ChunkSize:    cs.chunkSize,
		ChunkOverlap: cs.chunkOverlap,
		Separators:   cs.separators,
	}
}

// EstimateChunkCount 估算文本会被切割成多少个块
func (cs *ChunkSplice) EstimateChunkCount(text string) int {
	if text == "" || utf8.RuneCountInString(text) == 0 {
		return 0
	}
	runeCount := utf8.RuneCountInString(text)
	if runeCount <= cs.chunkSize {
		return 1
	}
	// 简单估算：总长度 / (块大小 - 重叠大小)
	effectiveChunkSize := cs.chunkSize - cs.chunkOverlap
	if effectiveChunkSize <= 0 {
		return 1
	}
	return (runeCount + effectiveChunkSize - 1) / effectiveChunkSize
}
