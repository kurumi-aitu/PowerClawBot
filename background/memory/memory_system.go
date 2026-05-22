package memory

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"power-claw-bot/common/enums"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"power-claw-bot/memory/utils"
	"regexp"
	"strings"
)

const (
	maxFactCount        = 1000
	maxPreferenceCount  = 200
	similarityThreshold = 0.9
)

// FactIndexItem 事实记忆索引项
type FactIndexItem struct {
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Vector      []float64 `json:"vector"`
	FileName    string    `json:"fileName"`
}

// FactIndex 事实记忆索引
type FactIndex struct {
	Facts []FactIndexItem `json:"facts"`
}

// UserPreferenceItem 用户偏好项
type UserPreferenceItem struct {
	Contents []string `json:"contents"`
	Reason   string   `json:"reason"`
}

// UserPreferenceStorage 用户偏好存储结构
type UserPreferenceStorage struct {
	Preferences struct {
		Like    []UserPreferenceItem `json:"like"`
		Dislike []UserPreferenceItem `json:"dislike"`
	} `json:"preferences"`
}

// MemorySystem 记忆系统，实现 IAgentMemorySystem 接口
type MemorySystem struct {
	config             interfaces.IPowerClawConfig
	logger             interfaces.ILogger
	textEmbedding      interfaces.ITextEmbedding
	contextAutoCompact *ContextAutoCompact
	middleware         interfaces.IMessageOrientedMiddleware
}

// NewMemorySystem 创建记忆系统
func NewMemorySystem() *MemorySystem {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	textEmbedding := serverids.GetTextEmbedding()

	var autoCompact = NewContextAutoCompact()

	return &MemorySystem{
		config:             config,
		logger:             logger,
		textEmbedding:      textEmbedding,
		contextAutoCompact: autoCompact,
		middleware:         serverids.GetMessageOrientedMiddleware(),
	}
}

// getMemoryRootDir 获取用户记忆根目录
func (m *MemorySystem) getMemoryRootDir(username string) string {
	return filepath.Join(m.config.GetRootDir(), "users", username, "memory")
}

// getPreferenceFilePath 获取用户偏好文件路径
func (m *MemorySystem) getPreferenceFilePath(username string) string {
	return filepath.Join(m.getMemoryRootDir(username), "preference", "user_preference.json")
}

// getFactDir 获取事实记忆目录
func (m *MemorySystem) getFactDir(username string) string {
	return filepath.Join(m.getMemoryRootDir(username), "fact")
}

// getFactIndexPath 获取事实索引文件路径
func (m *MemorySystem) getFactIndexPath(username string) string {
	return filepath.Join(m.getFactDir(username), "index.json")
}

// getFactFilePath 获取事实文件路径
func (m *MemorySystem) getFactFilePath(username string, fileName string) string {
	return filepath.Join(m.getFactDir(username), fileName)
}

// readFactIndex 读取事实索引
func (m *MemorySystem) readFactIndex(username string) FactIndex {
	indexPath := m.getFactIndexPath(username)
	var index FactIndex
	if err := utils.ReadJsonFile(indexPath, &index); err != nil {
		return FactIndex{Facts: make([]FactIndexItem, 0)}
	}
	return index
}

// writeFactIndex 写入事实索引
func (m *MemorySystem) writeFactIndex(username string, index FactIndex) error {
	indexPath := m.getFactIndexPath(username)
	return utils.WriteJsonFile(indexPath, index)
}

// generateFactFileName 生成新的事实文件名
func (m *MemorySystem) generateFactFileName(username string) string {
	index := m.readFactIndex(username)
	maxNum := 0
	re := regexp.MustCompile(`fact_(\d+)\.md`)
	for _, fact := range index.Facts {
		matches := re.FindStringSubmatch(fact.FileName)
		if len(matches) > 1 {
			num := 0
			fmt.Sscanf(matches[1], "%d", &num)
			if num > maxNum {
				maxNum = num
			}
		}
	}
	return fmt.Sprintf("fact_%d.md", maxNum+1)
}

// saveFact 保存事实记忆
func (m *MemorySystem) saveFact(username string, name string, description string, content string) error {
	fileName := m.generateFactFileName(username)
	filePath := m.getFactFilePath(username, fileName)

	// 生成向量
	vector, err := m.textEmbedding.Embed(description)
	if err != nil {
		return fmt.Errorf("生成向量失败: %w", err)
	}

	// 保存事实内容
	if err := utils.WriteTextFile(filePath, content); err != nil {
		return fmt.Errorf("保存事实文件失败: %w", err)
	}

	// 更新索引
	index := m.readFactIndex(username)
	index.Facts = append(index.Facts, FactIndexItem{
		Name:        name,
		Description: description,
		Vector:      vector,
		FileName:    fileName,
	})
	if err := m.writeFactIndex(username, index); err != nil {
		return fmt.Errorf("更新事实索引失败: %w", err)
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("保存事实记忆: %s -> %s", name, fileName))
	}
	return nil
}

// searchFacts 根据向量相似度搜索事实记忆
func (m *MemorySystem) searchFacts(username string, queryVector []float64, topK int, threshold float64) []FactIndexItem {
	if topK <= 0 {
		topK = 5
	}

	index := m.readFactIndex(username)

	type scoredFact struct {
		FactIndexItem
		Similarity float64
	}

	results := make([]scoredFact, 0, len(index.Facts))
	for _, fact := range index.Facts {
		similarity := utils.CosineSimilarity(queryVector, fact.Vector)
		results = append(results, scoredFact{
			FactIndexItem: fact,
			Similarity:    similarity,
		})
	}

	// 按相似度排序（冒泡排序）
	for i := 0; i < len(results); i++ {
		for j := i + 1; j < len(results); j++ {
			if results[j].Similarity > results[i].Similarity {
				results[i], results[j] = results[j], results[i]
			}
		}
	}

	// 过滤低于阈值的结果
	filtered := make([]FactIndexItem, 0)
	for _, r := range results {
		if threshold > 0 && r.Similarity < threshold {
			continue
		}
		filtered = append(filtered, r.FactIndexItem)
		if len(filtered) >= topK {
			break
		}
	}

	return filtered
}

// findSimilarFact 检查是否存在相似的事实记忆
func (m *MemorySystem) findSimilarFact(username string, description string) (*FactIndexItem, error) {
	vector, err := m.textEmbedding.Embed(description)
	if err != nil {
		return nil, err
	}
	similar := m.searchFacts(username, vector, 1, similarityThreshold)
	if len(similar) > 0 {
		return &similar[0], nil
	}
	return nil, nil
}

// compactFactMemories 使用 LLM 整合事实记忆
func (m *MemorySystem) compactFactMemories(username string, ctx interfaces.IAgentBuildMessageContext) error {
	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("事实记忆数量超过限制，开始整合: %s", username))
	}

	index := m.readFactIndex(username)
	totalCount := len(index.Facts)

	// 读取所有事实内容
	type factWithContent struct {
		Name        string `json:"name"`
		Description string `json:"description"`
		Content     string `json:"content"`
		FileName    string `json:"fileName"`
	}

	factsWithContent := make([]factWithContent, 0)
	for _, fact := range index.Facts {
		content, err := utils.ReadTextFile(m.getFactFilePath(username, fact.FileName))
		if err != nil {
			if m.logger != nil {
				m.logger.Warn(fmt.Sprintf("读取事实记忆失败: %s", fact.FileName))
			}
			continue
		}
		factsWithContent = append(factsWithContent, factWithContent{
			Name:        fact.Name,
			Description: fact.Description,
			Content:     content,
			FileName:    fact.FileName,
		})
	}

	systemPrompt := "你是一个专业的记忆整合助手。你的任务是将用户的多个相似或相关的事实记忆合并，减少冗余，同时保留所有重要信息。\n请遵循以下原则：\n1. 合并语义相似或相关的事实记忆\n2. 保留所有关键信息，不丢失重要内容\n3. 确保合并后的描述清晰准确（不超过50个字）\n4. 目标是将事实数量减少到 800 条以内"

	factsJSON, _ := json.MarshalIndent(factsWithContent, "", "  ")
	compactPrompt := fmt.Sprintf("请整合以下事实记忆，将相似或相关的项合并，减少冗余：\n\n当前事实记忆数据（共 %d 条）：\n%s\n\n请返回整合后的事实记忆数据。目标是将数量减少到 800 条以内，同时保留所有重要信息。\n\n返回格式：\n```json\n{\n  \"facts\": [\n    {\n      \"name\": \"事实名称\",\n      \"description\": \"事实简短说明（不超过50个字）\",\n      \"content\": \"事实详细内容\"\n    }\n  ]\n}\n```", totalCount, string(factsJSON))

	responseText, err := fakeAgentToAsk(systemPrompt, compactPrompt, ctx, "FactMemoryCompactor", "事实记忆整合助手")
	if err != nil {
		if m.logger != nil {
			m.logger.Error("事实记忆整合失败", err)
		}
		return err
	}

	// 解析 JSON 响应
	jsonMatch := regexp.MustCompile("(?s)```json\\s*(\\{.*?\\})\\s*```").FindStringSubmatch(responseText)
	if len(jsonMatch) < 2 {
		if m.logger != nil {
			m.logger.Warn("无法解析事实记忆整合结果")
		}
		return nil
	}

	var compacted struct {
		Facts []struct {
			Name        string `json:"name"`
			Description string `json:"description"`
			Content     string `json:"content"`
		} `json:"facts"`
	}
	if err := json.Unmarshal([]byte(jsonMatch[1]), &compacted); err != nil {
		if m.logger != nil {
			m.logger.Warn("事实记忆整合结果格式错误")
		}
		return nil
	}

	// 删除旧的事实文件
	for _, fact := range index.Facts {
		if err := utils.DeleteFile(m.getFactFilePath(username, fact.FileName)); err != nil {
			if m.logger != nil {
				m.logger.Warn(fmt.Sprintf("删除旧事实文件失败: %s", fact.FileName))
			}
		}
	}

	// 重建索引
	newIndex := FactIndex{Facts: make([]FactIndexItem, 0)}
	fileCounter := 1

	for _, fact := range compacted.Facts {
		if fact.Name != "" && fact.Description != "" && fact.Content != "" {
			fileName := fmt.Sprintf("fact_%d.md", fileCounter)
			filePath := m.getFactFilePath(username, fileName)
			vector, err := m.textEmbedding.Embed(fact.Description)
			if err != nil {
				continue
			}

			utils.WriteTextFile(filePath, fact.Content)
			newIndex.Facts = append(newIndex.Facts, FactIndexItem{
				Name:        fact.Name,
				Description: fact.Description,
				Vector:      vector,
				FileName:    fileName,
			})
			fileCounter++
		}
	}

	m.writeFactIndex(username, newIndex)

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("事实记忆整合完成: %d → %d 条", totalCount, len(newIndex.Facts)))
	}
	return nil
}

// refineMemories 使用 LLM 提炼记忆内容
func (m *MemorySystem) refineMemories(userMessage string, memories string, ctx interfaces.IAgentBuildMessageContext) (string, error) {
	systemPrompt := "你是一个专业的记忆提炼助手。你的任务是分析用户的查询和记忆内容，提取与查询真正相关的信息。\n请遵循以下原则：\n1. 仔细分析用户查询的意图和关键词\n2. 评估每条记忆与查询的相关性\n3. 只保留与查询直接相关的记忆\n4. 如果没有相关记忆，返回 \"NONE\"\n5. 保持记忆的原始结构和格式"

	refinePrompt := fmt.Sprintf("用户查询：\n%s\n\n相关记忆：\n%s\n\n请分析上述记忆，只保留与用户查询真正相关的部分。如果没有相关内容，返回 \"NONE\"。\n\n要求：\n1. 保持 Markdown 格式\n2. 保留标题结构（## 和 ###）\n3. 删除不相关的内容\n4. 如果某个大类别下没有相关内容，删除整个大类别", userMessage, memories)

	responseText, err := fakeAgentToAsk(systemPrompt, refinePrompt, ctx, "MemoryRefiner", "记忆提炼助手")
	if err != nil {
		if m.logger != nil {
			m.logger.Error("记忆提炼失败，返回原始记忆", err)
		}
		return memories, nil
	}

	trimmedResponse := strings.TrimSpace(responseText)
	if trimmedResponse == "NONE" || trimmedResponse == "" {
		if m.logger != nil {
			m.logger.Debug("LLM 提炼后没有相关记忆")
		}
		return "", nil
	}

	if m.logger != nil {
		m.logger.Debug(fmt.Sprintf("记忆提炼完成，原始长度: %d, 提炼后长度: %d", len(memories), len(trimmedResponse)))
	}
	return trimmedResponse, nil
}

// Rememory 回忆相关的内容，提取相关记忆并且返回
func (m *MemorySystem) Rememory(userMessage string, ctx interfaces.IAgentBuildMessageContext) (*string, error) {
	if ctx == nil || ctx.GetUserSessionContext() == nil {
		if m.logger != nil {
			m.logger.Warn("无法获取用户名，跳过记忆检索")
		}
		return nil, nil
	}

	username := ctx.GetUserSessionContext().GetUsername()
	if username == "" {
		return nil, nil
	}

	memories := make([]string, 0)

	// 1. 读取用户偏好记忆
	preference, _ := m.GetUserPreference(username)
	if preference != nil && *preference != "" {
		memories = append(memories, "## 用户偏好\n"+*preference)
	}

	// 2. 根据用户输入搜索相关的事实记忆
	queryVector, err := m.textEmbedding.Embed(userMessage)
	if err != nil {
		if m.logger != nil {
			m.logger.Error("搜索事实记忆失败", err)
		}
	} else {
		relatedFacts := m.searchFacts(username, queryVector, 5, 0)
		if len(relatedFacts) > 0 {
			factContents := make([]string, 0)
			for _, fact := range relatedFacts {
				content, err := utils.ReadTextFile(m.getFactFilePath(username, fact.FileName))
				if err != nil {
					if m.logger != nil {
						m.logger.Warn(fmt.Sprintf("读取事实记忆失败: %s", fact.FileName))
					}
					continue
				}
				factContents = append(factContents, fmt.Sprintf("### %s\n%s", fact.Name, content))
			}
			if len(factContents) > 0 {
				memories = append(memories, "## 相关事实记忆\n"+strings.Join(factContents, "\n\n"))
			}
		}
	}

	if len(memories) == 0 {
		return nil, nil
	}

	rawMemories := strings.Join(memories, "\n\n")

	// 3. 使用 LLM 提炼记忆
	refinedMemories, err := m.refineMemories(userMessage, rawMemories, ctx)
	if err != nil {
		return nil, err
	}

	if refinedMemories == "" {
		return nil, nil
	}

	return &refinedMemories, nil
}

// ArchiveMemory 归档上下文为记忆
func (m *MemorySystem) ArchiveMemory(ctx interfaces.IAgentBuildMessageContext) error {
	if ctx.GetAgent().IsFake {
		return nil
	}

	defer func() {
		afterTokens := utils.EstimateTokensForMessages(ctx.GetModelContextMessages())
		// UpdateTokens 更新令牌数
		ctx.UpdateTokens(afterTokens)
		// 发送更新令牌数事件
		m.middleware.SendMessageEvent(ctx.GetUserSessionContext().GetSessionId(), ctx.GetAgent(), enums.ChannelMessageTypeUpdateAgentTokens, &messages.UpdateAgentTokensEventData{
			AgentName: ctx.GetAgent().Name,
			Tokens:    afterTokens,
		})
	}()

	// 检查上下文是否为空
	if ctx == nil || ctx.GetUserSessionContext() == nil {
		m.logger.Warn("无法获取用户名，跳过记忆归档")
		return nil
	}

	username := ctx.GetUserSessionContext().GetUsername()
	if username == "" {
		return nil
	}

	// 尝试触发上下文压缩
	compactResult, err := m.contextAutoCompact.AutoCompact(ctx)
	if err != nil {
		if m.logger != nil {
			m.logger.Error("归档记忆失败", err)
		}
		return err
	}

	// 只有在触发了压缩时才进行事实提取和归档
	if !compactResult.Compacted || compactResult.Summary == "" {
		m.logger.Debug(fmt.Sprintf("未触发上下文压缩，跳过记忆归档。原因: %s", compactResult.Reason))
		return nil
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("上下文已压缩: %d tokens → %d tokens", compactResult.BeforeTokens, compactResult.AfterTokens))
	}

	// 从压缩的摘要中提取事实
	contentToAnalyze := fmt.Sprintf("[压缩的历史对话]\n%s", compactResult.Summary)

	systemPrompt := "你是一个专业的事实提取助手。你的任务是从对话中提取长期有价值的事实信息。\n请遵循以下原则：\n1. 只提取客观的、长期有价值的事实\n2. 忽略临时性的、短期的信息\n3. 确保描述简洁明了（不超过50个字）"

	extractPrompt := fmt.Sprintf("请从以下压缩后的对话摘要中提取长期有价值的事实信息。如果没有需要记录的事实，返回 \"NONE\"。\n\n压缩后的对话摘要：\n%s\n\n请以 JSON 格式返回提取的事实，格式如下：\n```json\n{\n  \"facts\": [\n    {\n      \"name\": \"事实名称\",\n      \"description\": \"事实简短说明（不超过50个字）\",\n      \"content\": \"事实详细内容\"\n    }\n  ]\n}\n```\n\n如果没有需要记录的事实，只返回：NONE", contentToAnalyze)

	responseText, err := fakeAgentToAsk(systemPrompt, extractPrompt, ctx, "FactExtractor", "事实提取助手")
	if err != nil {
		m.logger.Error("归档记忆失败", err)
		return err
	}

	trimmedResponse := strings.TrimSpace(responseText)
	if trimmedResponse == "NONE" {
		if m.logger != nil {
			m.logger.Info("没有需要归档的事实记忆")
		}
		return nil
	}

	// 解析 JSON 响应
	jsonMatch := regexp.MustCompile("(?s)```json\\s*(\\{.*?\\})\\s*```").FindStringSubmatch(trimmedResponse)
	if len(jsonMatch) < 2 {
		if m.logger != nil {
			m.logger.Warn("无法解析事实提取结果")
		}
		return nil
	}

	var extracted struct {
		Facts []struct {
			Name        string `json:"name"`
			Description string `json:"description"`
			Content     string `json:"content"`
		} `json:"facts"`
	}
	if err := json.Unmarshal([]byte(jsonMatch[1]), &extracted); err != nil {
		m.logger.Warn("事实提取结果格式错误")
		return nil
	}

	// 保存提取的事实
	savedCount := 0
	for _, fact := range extracted.Facts {
		if fact.Name != "" && fact.Description != "" && fact.Content != "" {
			if err := m.saveFact(username, fact.Name, fact.Description, fact.Content); err != nil {
				if m.logger != nil {
					m.logger.Warn(fmt.Sprintf("保存事实记忆失败: %s", fact.Name))
				}
				continue
			}
			savedCount++
		}
	}

	m.logger.Info(fmt.Sprintf("成功归档 %d 条事实记忆 (来源: 压缩后的对话摘要)", savedCount))
	return nil
}

// readUserPreferenceStorage 读取用户偏好存储
func (m *MemorySystem) readUserPreferenceStorage(username string) UserPreferenceStorage {
	filePath := m.getPreferenceFilePath(username)
	var storage UserPreferenceStorage
	if err := utils.ReadJsonFile(filePath, &storage); err != nil {
		return UserPreferenceStorage{}
	}
	if storage.Preferences.Like == nil {
		storage.Preferences.Like = make([]UserPreferenceItem, 0)
	}
	if storage.Preferences.Dislike == nil {
		storage.Preferences.Dislike = make([]UserPreferenceItem, 0)
	}
	return storage
}

// writeUserPreferenceStorage 写入用户偏好存储
func (m *MemorySystem) writeUserPreferenceStorage(username string, storage UserPreferenceStorage) error {
	filePath := m.getPreferenceFilePath(username)
	return utils.WriteJsonFile(filePath, storage)
}

// countPreferences 计算偏好总数
func (m *MemorySystem) countPreferences(storage UserPreferenceStorage) int {
	return len(storage.Preferences.Like) + len(storage.Preferences.Dislike)
}

// compactUserPreferences 使用 LLM 整合用户偏好
func (m *MemorySystem) compactUserPreferences(username string, storage UserPreferenceStorage, ctx interfaces.IAgentBuildMessageContext) UserPreferenceStorage {
	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("用户偏好数量超过限制，开始整合: %s", username))
	}

	systemPrompt := "你是一个专业的偏好整合助手。你的任务是将用户的多个相似偏好项合并，减少冗余，同时保留所有重要信息。\n请遵循以下原则：\n1. 合并语义相似或相关的偏好项\n2. 保留所有关键信息，不丢失重要内容\n3. 确保合并后的理由清晰准确\n4. 目标是将偏好数量减少到 150 条以内"

	storageJSON, _ := json.MarshalIndent(storage, "", "  ")
	compactPrompt := fmt.Sprintf("请整合以下用户偏好，将相似或相关的项合并，减少冗余：\n\n当前偏好数据：\n%s\n\n请返回整合后的偏好数据，格式与输入相同。目标是将总数量减少到 150 条以内，同时保留所有重要信息。\n\n返回格式：\n```json\n{\n  \"preferences\": {\n    \"like\": [...],\n    \"dislike\": [...]\n  }\n}\n```", string(storageJSON))

	responseText, err := fakeAgentToAsk(systemPrompt, compactPrompt, ctx, "PreferenceCompactor", "偏好整合助手")
	if err != nil {
		if m.logger != nil {
			m.logger.Error("偏好整合失败", err)
		}
		return storage
	}

	// 解析 JSON 响应
	jsonMatch := regexp.MustCompile("(?s)```json\\s*(\\{.*?\\})\\s*```").FindStringSubmatch(responseText)
	if len(jsonMatch) < 2 {
		if m.logger != nil {
			m.logger.Warn("无法解析偏好整合结果，保持原样")
		}
		return storage
	}

	var compacted UserPreferenceStorage
	if err := json.Unmarshal([]byte(jsonMatch[1]), &compacted); err != nil {
		if m.logger != nil {
			m.logger.Warn("偏好整合结果格式错误，保持原样")
		}
		return storage
	}

	if compacted.Preferences.Like == nil {
		compacted.Preferences.Like = make([]UserPreferenceItem, 0)
	}
	if compacted.Preferences.Dislike == nil {
		compacted.Preferences.Dislike = make([]UserPreferenceItem, 0)
	}

	compactedCount := m.countPreferences(compacted)
	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("偏好整合完成: %d → %d 条", m.countPreferences(storage), compactedCount))
	}

	return compacted
}

// SaveFactMemory 保存长期记忆
func (m *MemorySystem) SaveFactMemory(name string, describe string, fact string, ctx interfaces.IAgentBuildMessageContext) error {
	if ctx == nil || ctx.GetUserSessionContext() == nil {
		if m.logger != nil {
			m.logger.Warn("无法获取用户名，跳过事实记忆保存")
		}
		return nil
	}

	username := ctx.GetUserSessionContext().GetUsername()
	if username == "" {
		return nil
	}

	// 检查是否存在相似的记忆（去重）
	similarFact, err := m.findSimilarFact(username, describe)
	if err != nil {
		if m.logger != nil {
			m.logger.Warn("检查相似事实记忆失败")
		}
	}
	if similarFact != nil {
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("发现相似的事实记忆，跳过保存: %s (相似于: %s)", name, similarFact.Name))
		}
		return nil
	}

	// 保存新的事实记忆
	if err := m.saveFact(username, name, describe, fact); err != nil {
		return err
	}

	// 检查事实记忆总数
	index := m.readFactIndex(username)
	totalCount := len(index.Facts)

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("保存事实记忆成功: %s, 当前总数: %d", name, totalCount))
	}

	// 如果超过限制，触发整合
	if totalCount > maxFactCount && ctx != nil {
		if m.logger != nil {
			m.logger.Info(fmt.Sprintf("事实记忆数量超过 %d 条，触发整合: %d", maxFactCount, totalCount))
		}
		return m.compactFactMemories(username, ctx)
	}

	return nil
}

// SaveUserPreference 保存用户偏好
func (m *MemorySystem) SaveUserPreference(username string, preference interfaces.UserPreference, ctx interfaces.IAgentBuildMessageContext) error {
	// 读取现有偏好
	storage := m.readUserPreferenceStorage(username)

	// 添加新偏好
	newItem := UserPreferenceItem{
		Contents: preference.Contents,
		Reason:   preference.Reason,
	}

	if preference.Islike {
		storage.Preferences.Like = append(storage.Preferences.Like, newItem)
	} else {
		storage.Preferences.Dislike = append(storage.Preferences.Dislike, newItem)
	}

	// 检查是否需要整合
	finalStorage := storage
	totalCount := m.countPreferences(storage)

	if totalCount > maxPreferenceCount && ctx != nil {
		finalStorage = m.compactUserPreferences(username, storage, ctx)
		finalCount := m.countPreferences(finalStorage)
		if finalCount > maxPreferenceCount {
			if m.logger != nil {
				m.logger.Warn(fmt.Sprintf("偏好整合后仍超过限制: %d 条", finalCount))
			}
		}
	} else if totalCount > maxPreferenceCount {
		if m.logger != nil {
			m.logger.Warn(fmt.Sprintf("偏好数量超过限制但未提供 context，无法整合: %d 条", totalCount))
		}
	}

	// 保存偏好
	if err := m.writeUserPreferenceStorage(username, finalStorage); err != nil {
		return err
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("保存用户偏好: %s, 当前数量: %d", username, m.countPreferences(finalStorage)))
	}
	return nil
}

// GetUserPreference 获取用户偏好
func (m *MemorySystem) GetUserPreference(username string) (*string, error) {
	storage := m.readUserPreferenceStorage(username)

	// 如果没有任何偏好，返回 nil
	if len(storage.Preferences.Like) == 0 && len(storage.Preferences.Dislike) == 0 {
		if m.logger != nil {
			m.logger.Debug(fmt.Sprintf("用户偏好为空: %s", username))
		}
		return nil, nil
	}

	// 格式化为 Markdown 文本
	lines := make([]string, 0)

	if len(storage.Preferences.Like) > 0 {
		lines = append(lines, "### 喜欢的内容")
		for i, item := range storage.Preferences.Like {
			lines = append(lines, fmt.Sprintf("%d. %s", i+1, strings.Join(item.Contents, "、")))
			lines = append(lines, fmt.Sprintf("   理由: %s", item.Reason))
		}
	}

	if len(storage.Preferences.Dislike) > 0 {
		if len(lines) > 0 {
			lines = append(lines, "")
		}
		lines = append(lines, "### 不喜欢的内容")
		for i, item := range storage.Preferences.Dislike {
			lines = append(lines, fmt.Sprintf("%d. %s", i+1, strings.Join(item.Contents, "、")))
			lines = append(lines, fmt.Sprintf("   理由: %s", item.Reason))
		}
	}

	if m.logger != nil {
		m.logger.Info(fmt.Sprintf("读取用户偏好: %s, 喜欢: %d, 不喜欢: %d", username, len(storage.Preferences.Like), len(storage.Preferences.Dislike)))
	}

	result := strings.Join(lines, "\n")
	return &result, nil
}

// fakeAgentToAsk 使用 LLM 代理进行问答
func fakeAgentToAsk(systemPrompt string, prompt string, agentCtx interfaces.IAgentBuildMessageContext, agentName string, agentDescribe string) (string, error) {
	model := serverids.GetModel()
	if model == nil {
		return "", fmt.Errorf("未找到模型服务")
	}

	// 创建临时上下文
	tmpContext := agentCtx.ForkContext()
	tmpContext.SetAgent(&messages.Agent{
		Name:         agentName,
		Describe:     agentDescribe,
		SystemPrompt: systemPrompt,
		IsEnabled:    boolPtr(true),
		Temperature:  float64Ptr(1),
	})
	tmpContext.AppendMessage(messages.NewUserMessage(prompt, agentName, nil))

	// 调用模型
	res, err := model.Chat(tmpContext)
	if err != nil {
		return "", err
	}

	return res.Content, nil
}

func boolPtr(b bool) *bool          { return &b }
func float64Ptr(f float64) *float64 { return &f }
