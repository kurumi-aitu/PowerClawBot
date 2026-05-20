package utils

import (
	"fmt"
	"strings"
)

// RecursiveTextSplitter 递归文本分割器
type RecursiveTextSplitter struct {
	chunkSize    int
	chunkOverlap int
	separators   []string
}

// DefaultSeparators 默认分隔符列表
var DefaultSeparators = []string{"\n\n", "\n", "。", ".", "!", "?", ";", " ", ""}

// NewRecursiveTextSplitter 创建递归文本分割器
func NewRecursiveTextSplitter(chunkSize, chunkOverlap int, separators []string) (*RecursiveTextSplitter, error) {
	if chunkSize <= 0 {
		return nil, fmt.Errorf("chunkSize must be greater than 0")
	}
	if chunkOverlap < 0 {
		return nil, fmt.Errorf("chunkOverlap cannot be negative")
	}
	if chunkOverlap >= chunkSize {
		return nil, fmt.Errorf("chunkOverlap must be less than chunkSize")
	}
	if separators == nil {
		separators = DefaultSeparators
	}
	return &RecursiveTextSplitter{
		chunkSize:    chunkSize,
		chunkOverlap: chunkOverlap,
		separators:   separators,
	}, nil
}

// SplitText 分割文本为多个块
func (s *RecursiveTextSplitter) SplitText(text string) []string {
	if text == "" {
		return nil
	}
	if len(text) <= s.chunkSize {
		return []string{text}
	}
	splits := s.recursiveSplit(text, s.separators)
	return s.mergeSplits(splits)
}

// recursiveSplit 递归分割逻辑
func (s *RecursiveTextSplitter) recursiveSplit(text string, separators []string) []string {
	if len(text) <= s.chunkSize {
		return []string{text}
	}
	if len(separators) == 0 {
		var result []string
		for i := 0; i < len(text); i += s.chunkSize {
			end := i + s.chunkSize
			if end > len(text) {
				end = len(text)
			}
			result = append(result, text[i:end])
		}
		return result
	}

	separator := separators[0]
	remainingSeparators := separators[1:]

	if separator == "" {
		return s.recursiveSplit(text, nil)
	}

	parts := strings.Split(text, separator)
	if len(parts) == 1 {
		return s.recursiveSplit(text, remainingSeparators)
	}

	var result []string
	currentChunk := ""

	for i, part := range parts {
		partWithSep := part
		if i < len(parts)-1 {
			partWithSep = part + separator
		}

		if len(partWithSep) > s.chunkSize {
			if currentChunk != "" {
				result = append(result, currentChunk)
				currentChunk = ""
			}
			subSplits := s.recursiveSplit(partWithSep, remainingSeparators)
			result = append(result, subSplits...)
			continue
		}

		if len(currentChunk)+len(partWithSep) > s.chunkSize {
			if currentChunk != "" {
				result = append(result, currentChunk)
			}
			currentChunk = partWithSep
		} else {
			currentChunk += partWithSep
		}
	}

	if currentChunk != "" {
		result = append(result, currentChunk)
	}

	return result
}

// mergeSplits 合并小块并添加重叠
func (s *RecursiveTextSplitter) mergeSplits(splits []string) []string {
	if len(splits) == 0 {
		return nil
	}
	if s.chunkOverlap == 0 {
		return splits
	}

	result := make([]string, len(splits))
	for i, chunk := range splits {
		if i > 0 && s.chunkOverlap > 0 {
			prevChunk := splits[i-1]
			overlapStart := len(prevChunk) - s.chunkOverlap
			if overlapStart < 0 {
				overlapStart = 0
			}
			result[i] = prevChunk[overlapStart:] + chunk
		} else {
			result[i] = chunk
		}
	}
	return result
}
