package agents

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/database"
	"power-claw-bot/common/interfaces"
	"power-claw-bot/common/messages"
	serverids "power-claw-bot/common/serverIds"
	"sync"
	"time"

	sq "github.com/Masterminds/squirrel"
)

// skillRow 技能数据库行（对应 skills 表）
type skillRow struct {
	ID            int64   `db:"id"`
	Name          string  `db:"name"`
	Description   *string `db:"description"`
	Prompt        *string `db:"prompt"`
	RootDir       *string `db:"root_dir"`
	SkillFileName *string `db:"skill_file_name"`
	IsGlobal      bool    `db:"is_global"`
	IsEnabled     bool    `db:"is_enabled"`
	CreatedAt     int64   `db:"created_at"`
	UpdatedAt     int64   `db:"updated_at"`
}

// SkillManager 技能管理器实现（数据库版本）
type SkillManager struct {
	db     database.IDatabase
	config interfaces.IPowerClawConfig
	logger interfaces.ILogger
	skills []messages.Skill
	mu     sync.Mutex
}

// NewSkillManager 创建技能管理器
func NewSkillManager() *SkillManager {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	db := serverids.GetDataBase()

	return &SkillManager{
		db:     db,
		config: config,
		logger: logger,
		skills: make([]messages.Skill, 0),
	}
}

// LoadSkillsToMemory 从数据库加载技能到内存
// 如果 IsInitDatabase 为 false，则从本地 skills 目录加载技能到数据库
func (sm *SkillManager) LoadSkillsToMemory() error {
	ctx := context.Background()
	b := database.NewBuilder(sm.db.GetDialect())

	// 检查是否需要从本地目录初始化数据库
	if !sm.config.GetIsInitDatabase() {
		if sm.logger != nil {
			sm.logger.Info("[SkillManager] 首次初始化，从本地目录加载技能...")
		}
		if err := sm.loadSkillsFromDirectory(); err != nil {
			if sm.logger != nil {
				sm.logger.Error("[SkillManager] 从本地目录加载技能失败", err)
			}
			// 不返回错误，允许继续启动
		}
	}

	// 查询所有技能加载到内存
	query, args, err := b.Select("*").From("skills").OrderBy("name ASC").ToSql()
	if err != nil {
		return err
	}
	var rows []*skillRow
	if err := sm.db.SelectContext(ctx, &rows, query, args...); err != nil {
		return fmt.Errorf("加载技能失败: %w", err)
	}

	for _, row := range rows {
		sm.skills = append(sm.skills, skillRowToMessage(row))
	}

	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("[SkillManager] 加载 %d 个技能", len(sm.skills)))
	}
	return nil
}

// loadSkillsFromDirectory 从本地 skills 目录加载技能到数据库
func (sm *SkillManager) loadSkillsFromDirectory() error {
	// 获取 rootDir
	rootDir := sm.config.GetRootDir()
	skillsDir := filepath.Join(rootDir, "skills")

	// 检查 skills 目录是否存在
	if _, err := os.Stat(skillsDir); os.IsNotExist(err) {
		if sm.logger != nil {
			sm.logger.Info(fmt.Sprintf("[SkillManager] 技能目录不存在: %s", skillsDir))
		}
		return nil
	}

	// 读取 skills 目录下的子目录
	entries, err := os.ReadDir(skillsDir)
	if err != nil {
		return fmt.Errorf("读取技能目录失败: %w", err)
	}

	loadedCount := 0
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}

		skillDir := filepath.Join(skillsDir, entry.Name())
		skill, err := LoadSkill(skillDir)
		if err != nil {
			if sm.logger != nil {
				sm.logger.Error(fmt.Sprintf("[SkillManager] 加载技能 %s 失败", entry.Name()), err)
			}
			continue
		}

		// 跳过没有名称和描述的技能
		if skill.Name == "" && skill.Describe == "" {
			continue
		}

		// 保存到数据库
		if _, err := sm.createSkillInDB(skill); err != nil {
			if sm.logger != nil {
				sm.logger.Error(fmt.Sprintf("[SkillManager] 保存技能 %s 到数据库失败", skill.Name), err)
			}
			continue
		}

		loadedCount++
		if sm.logger != nil {
			sm.logger.Info(fmt.Sprintf("[SkillManager] 已从目录加载技能: %s", skill.Name))
		}
	}

	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("[SkillManager] 从本地目录加载了 %d 个技能", loadedCount))
	}
	return nil
}

// createSkillInDB 在数据库中创建技能（如果已存在则更新）
func (sm *SkillManager) createSkillInDB(skill messages.Skill) (*messages.Skill, error) {
	ctx := context.Background()
	b := database.NewBuilder(sm.db.GetDialect())
	now := time.Now().UnixMilli()

	row := messageToSkillRow(skill)
	row.CreatedAt = now
	row.UpdatedAt = now

	// 检查是否已存在同名技能
	existsQuery, existsArgs, err := b.Select("COUNT(*)").From("skills").Where(sq.Eq{"name": skill.Name}).ToSql()
	if err != nil {
		return nil, err
	}
	var count int
	if err := sm.db.GetContext(ctx, &count, existsQuery, existsArgs...); err != nil {
		return nil, err
	}

	if count > 0 {
		// 已存在，更新
		updateQuery, updateArgs, err := b.Update("skills").
			Set("description", row.Description).
			Set("prompt", row.Prompt).
			Set("root_dir", row.RootDir).
			Set("skill_file_name", row.SkillFileName).
			Set("is_global", row.IsGlobal).
			Set("is_enabled", row.IsEnabled).
			Set("updated_at", now).
			Where(sq.Eq{"name": skill.Name}).
			ToSql()
		if err != nil {
			return nil, err
		}
		if _, err := sm.db.ExecContext(ctx, updateQuery, updateArgs...); err != nil {
			return nil, err
		}
		if sm.logger != nil {
			sm.logger.Info(fmt.Sprintf("[SkillManager] 技能已更新: %s", skill.Name))
		}
		return &skill, nil
	}

	// 不存在，创建
	query, args, err := b.Insert("skills").
		Columns("name", "description", "prompt", "root_dir", "skill_file_name", "is_global", "is_enabled", "created_at", "updated_at").
		Values(row.Name, row.Description, row.Prompt, row.RootDir, row.SkillFileName, row.IsGlobal, row.IsEnabled, row.CreatedAt, row.UpdatedAt).
		ToSql()
	if err != nil {
		return nil, err
	}
	if _, err := sm.db.ExecContext(ctx, query, args...); err != nil {
		return nil, err
	}

	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("[SkillManager] 技能已创建: %s", skill.Name))
	}
	return &skill, nil
}

// GetSkills 获取已加载的技能
func (sm *SkillManager) GetSkills() []messages.Skill {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	return sm.skills
}

// GetSkill 获取技能
func (sm *SkillManager) GetSkill(skillName string) (*messages.Skill, error) {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	for i := range sm.skills {
		if sm.skills[i].Name == skillName {
			return &sm.skills[i], nil
		}
	}
	return nil, fmt.Errorf("技能不存在: %s", skillName)
}

// GetEnabledSkills 获取所有启用的技能
func (sm *SkillManager) GetEnabledSkills() []messages.Skill {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	var result []messages.Skill
	for _, skill := range sm.skills {
		if skill.IsEnabled {
			result = append(result, skill)
		}
	}
	return result
}

// CreateSkill 创建技能（同时创建本地目录和 skill.md 文件）
func (sm *SkillManager) CreateSkill(skill messages.Skill) (*messages.Skill, error) {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	for _, s := range sm.skills {
		if s.Name == skill.Name {
			return nil, fmt.Errorf("技能已存在: %s", skill.Name)
		}
	}

	// 创建技能目录: config.rootDir / skills / <skillname> /
	skillDir := filepath.Join(sm.config.GetRootDir(), "skills", skill.Name)
	if err := os.MkdirAll(skillDir, 0755); err != nil {
		return nil, fmt.Errorf("创建技能目录失败: %w", err)
	}

	// 生成并写入 skill.md 文件
	skillMdPath := filepath.Join(skillDir, "skill.md")
	skillContent := GenerateSkillContent(skill)
	if err := os.WriteFile(skillMdPath, []byte(skillContent), 0644); err != nil {
		// 写入失败时清理已创建的目录
		os.RemoveAll(skillDir)
		return nil, fmt.Errorf("写入 skill.md 文件失败: %w", err)
	}

	// 设置技能的 RootDir 和 SkillFileName
	skill.RootDir = skillDir
	skill.SkillFileName = "skill.md"

	ctx := context.Background()
	b := database.NewBuilder(sm.db.GetDialect())
	now := time.Now().UnixMilli()

	row := messageToSkillRow(skill)
	row.CreatedAt = now
	row.UpdatedAt = now

	query, args, err := b.Insert("skills").
		Columns("name", "description", "prompt", "root_dir", "skill_file_name", "is_global", "is_enabled", "created_at", "updated_at").
		Values(row.Name, row.Description, row.Prompt, row.RootDir, row.SkillFileName, row.IsGlobal, row.IsEnabled, row.CreatedAt, row.UpdatedAt).
		ToSql()
	if err != nil {
		// SQL 构建失败时清理已创建的目录
		os.RemoveAll(skillDir)
		return nil, err
	}
	if _, err := sm.db.ExecContext(ctx, query, args...); err != nil {
		// 数据库写入失败时清理已创建的目录
		os.RemoveAll(skillDir)
		return nil, err
	}

	sm.skills = append(sm.skills, skill)
	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("[SkillManager] 技能已创建: %s, 目录: %s", skill.Name, skillDir))
	}
	return &skill, nil
}

// DeleteSkill 删除技能（同时删除数据库记录和本地目录）
func (sm *SkillManager) DeleteSkill(skillName string) error {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	// 1. 查找技能对应的本地目录
	var skillDir string
	for _, s := range sm.skills {
		if s.Name == skillName {
			if s.RootDir != "" {
				skillDir = s.RootDir
			} else {
				// 默认路径: {rootDir}/skills/{skillName}
				skillDir = filepath.Join(sm.config.GetRootDir(), "skills", skillName)
			}
			break
		}
	}

	// 2. 删除本地目录
	if skillDir != "" {
		if _, err := os.Stat(skillDir); err == nil {
			if err := os.RemoveAll(skillDir); err != nil {
				if sm.logger != nil {
					sm.logger.Warn(fmt.Sprintf("[SkillManager] 删除技能目录失败: %s, 错误: %v", skillDir, err))
				}
				// 目录删除失败不影响数据库删除，继续执行
			} else {
				if sm.logger != nil {
					sm.logger.Info(fmt.Sprintf("[SkillManager] 技能目录已删除: %s", skillDir))
				}
			}
		}
	}

	// 3. 删除数据库记录
	ctx := context.Background()
	b := database.NewBuilder(sm.db.GetDialect())
	query, args, err := b.Delete("skills").Where(sq.Eq{"name": skillName}).ToSql()
	if err != nil {
		return err
	}
	if _, err := sm.db.ExecContext(ctx, query, args...); err != nil {
		return err
	}

	// 4. 从内存列表中移除
	for i, s := range sm.skills {
		if s.Name == skillName {
			sm.skills = append(sm.skills[:i], sm.skills[i+1:]...)
			break
		}
	}

	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("[SkillManager] 技能已删除: %s", skillName))
	}
	return nil
}

// UpdateSkill 更新技能
func (sm *SkillManager) UpdateSkill(skill messages.Skill) (*messages.Skill, error) {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	ctx := context.Background()
	b := database.NewBuilder(sm.db.GetDialect())
	row := messageToSkillRow(skill)
	row.UpdatedAt = time.Now().UnixMilli()

	query, args, err := b.Update("skills").
		Set("description", row.Description).
		Set("prompt", row.Prompt).
		Set("root_dir", row.RootDir).
		Set("skill_file_name", row.SkillFileName).
		Set("is_global", row.IsGlobal).
		Set("is_enabled", row.IsEnabled).
		Set("updated_at", row.UpdatedAt).
		Where(sq.Eq{"name": skill.Name}).
		ToSql()
	if err != nil {
		return nil, err
	}
	result, err := sm.db.ExecContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		return nil, fmt.Errorf("技能不存在: %s", skill.Name)
	}

	for i := range sm.skills {
		if sm.skills[i].Name == skill.Name {
			sm.skills[i].Describe = skill.Describe
			sm.skills[i].Prompt = skill.Prompt
			sm.skills[i].IsEnabled = skill.IsEnabled
			sm.skills[i].Global = skill.Global
			break
		}
	}

	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("[SkillManager] 技能已更新: %s", skill.Name))
	}
	return &skill, nil
}

// DisableSkill 禁用技能
func (sm *SkillManager) DisableSkill(skillName string) error {
	return sm.modifyState(skillName, false)
}

// EnableSkill 启用技能
func (sm *SkillManager) EnableSkill(skillName string) error {
	return sm.modifyState(skillName, true)
}

func (sm *SkillManager) modifyState(skillName string, isEnabled bool) error {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	ctx := context.Background()
	b := database.NewBuilder(sm.db.GetDialect())
	query, args, err := b.Update("skills").
		Set("is_enabled", isEnabled).
		Set("updated_at", time.Now().UnixMilli()).
		Where(sq.Eq{"name": skillName}).
		ToSql()
	if err != nil {
		return err
	}
	if _, err := sm.db.ExecContext(ctx, query, args...); err != nil {
		return err
	}

	found := false
	for i := range sm.skills {
		if sm.skills[i].Name == skillName {
			sm.skills[i].IsEnabled = isEnabled
			found = true
			break
		}
	}
	if !found {
		return fmt.Errorf("技能不存在: %s", skillName)
	}

	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("[SkillManager] 技能 %s 已被%s", skillName, map[bool]string{true: "启用", false: "禁用"}[isEnabled]))
	}
	return nil
}

// GetSkillsForAgent 获取智能体的技能
func (sm *SkillManager) GetSkillsForAgent(agent messages.Agent) []messages.Skill {
	if agent.AllowAllSkills {
		return sm.GetEnabledSkills()
	}
	if len(agent.Skills) == 0 {
		return []messages.Skill{}
	}
	var result []messages.Skill
	for _, skillName := range agent.Skills {
		skill, err := sm.GetSkill(skillName)
		if err != nil {
			continue
		}
		result = append(result, *skill)
	}
	return result
}

// AddByDir 从目录添加技能（读取文件后存入数据库）
func (sm *SkillManager) AddByDir(dir string) error {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	skillName := filepath.Base(dir)
	for _, s := range sm.skills {
		if s.Name == skillName {
			return fmt.Errorf("技能 %s 已存在", skillName)
		}
	}

	skill, err := LoadSkill(dir)
	if err != nil {
		return err
	}

	ctx := context.Background()
	b := database.NewBuilder(sm.db.GetDialect())
	now := time.Now().UnixMilli()
	row := messageToSkillRow(skill)
	row.CreatedAt = now
	row.UpdatedAt = now

	query, args, err := b.Insert("skills").
		Columns("name", "description", "prompt", "root_dir", "skill_file_name", "is_global", "is_enabled", "created_at", "updated_at").
		Values(row.Name, row.Description, row.Prompt, row.RootDir, row.SkillFileName, row.IsGlobal, row.IsEnabled, row.CreatedAt, row.UpdatedAt).
		ToSql()
	if err != nil {
		return err
	}
	if _, err := sm.db.ExecContext(ctx, query, args...); err != nil {
		return err
	}

	sm.skills = append(sm.skills, skill)
	if sm.logger != nil {
		sm.logger.Info(fmt.Sprintf("[SkillManager] 技能已从目录添加: %s", skillName))
	}
	return nil
}

// ---------------------------------------------------------------------------
// 数据转换
// ---------------------------------------------------------------------------

func skillRowToMessage(row *skillRow) messages.Skill {
	skill := messages.Skill{
		IsEnabled: row.IsEnabled,
		Global:    row.IsGlobal,
		Name:      row.Name,
	}
	if row.Description != nil {
		skill.Describe = *row.Description
	}
	if row.Prompt != nil {
		skill.Prompt = *row.Prompt
	}
	if row.RootDir != nil {
		skill.RootDir = *row.RootDir
	}
	if row.SkillFileName != nil {
		skill.SkillFileName = *row.SkillFileName
	}
	return skill
}

func messageToSkillRow(skill messages.Skill) *skillRow {
	row := &skillRow{
		Name:      skill.Name,
		IsGlobal:  skill.Global,
		IsEnabled: skill.IsEnabled,
	}
	if skill.Describe != "" {
		row.Description = &skill.Describe
	}
	if skill.Prompt != "" {
		row.Prompt = &skill.Prompt
	}
	if skill.RootDir != "" {
		row.RootDir = &skill.RootDir
	}
	if skill.SkillFileName != "" {
		row.SkillFileName = &skill.SkillFileName
	}
	return row
}
