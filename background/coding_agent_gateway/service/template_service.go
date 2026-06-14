package service

import (
	"context"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"power-claw-bot/coding_agent_gateway/config"
	"power-claw-bot/coding_agent_gateway/interfaces"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/coding_agent_gateway/utils"
	commonInterfaces "power-claw-bot/common/interfaces"
	"strings"
	"sync"
	"time"

	"github.com/mholt/archives"
)

// TemplateService 模板管理服务
// 管理用户模板上传、工作空间初始化等功能
type TemplateService struct {
	logger        commonInterfaces.ILogger
	rootDir       string                  // 根目录
	uploadsDir    string                  // 上传临时目录
	templatesDir  string                  // 模板存放目录
	templateStore interfaces.ITemplateStore // 模板存储
	tasks         sync.Map                // 初始化任务状态 (sessionId -> *InitStatus)
	taskMutex     sync.Mutex
	stepCallbacks sync.Map // 步骤回调 (sessionId -> chan models.InitStep)
}

// NewTemplateService 创建模板服务实例
func NewTemplateService(logger commonInterfaces.ILogger, templateStore interfaces.ITemplateStore) *TemplateService {
	cfg := config.Get()
	rootDir := cfg.RootDir
	uploadsDir := filepath.Join(rootDir, "uploads")
	templatesDir := filepath.Join(rootDir, "templates")

	// 确保目录存在
	os.MkdirAll(uploadsDir, 0755)
	os.MkdirAll(templatesDir, 0755)

	return &TemplateService{
		logger:        logger,
		rootDir:       rootDir,
		uploadsDir:    uploadsDir,
		templatesDir:  templatesDir,
		templateStore: templateStore,
	}
}

// ==================== 模板管理 ====================

// SaveTemplate 保存用户上传的模板文件
// 流程：1. 保存到临时目录 -> 2. 移动到模板目录 -> 3. 保存到数据库
func (t *TemplateService) SaveTemplate(userId, fileName, description string, reader io.Reader) error {
	// 生成临时文件名（随机名称）
	ext := filepath.Ext(fileName)
	uploadId, err := utils.GeneratePreviewId()
	if err != nil {
		return fmt.Errorf("生成上传 ID 失败: %w", err)
	}
	uploadFileName := fmt.Sprintf("%s%s", uploadId, ext)
	uploadPath := filepath.Join(t.uploadsDir, uploadFileName)

	// 保存到临时目录
	file, err := os.Create(uploadPath)
	if err != nil {
		return fmt.Errorf("创建临时文件失败: %w", err)
	}
	defer file.Close()

	written, err := io.Copy(file, reader)
	if err != nil {
		os.Remove(uploadPath)
		return fmt.Errorf("保存临时文件失败: %w", err)
	}

	// 生成模板 ID
	templateId, err := utils.GeneratePreviewId()
	if err != nil {
		os.Remove(uploadPath)
		return fmt.Errorf("生成模板 ID 失败: %w", err)
	}

	// 移动到模板目录（guid.扩展名）
	templateFileName := fmt.Sprintf("%s%s", templateId, ext)
	templatePath := filepath.Join(t.templatesDir, templateFileName)

	if err := os.Rename(uploadPath, templatePath); err != nil {
		os.Remove(uploadPath)
		return fmt.Errorf("移动模板文件失败: %w", err)
	}

	// 保存到数据库
	if t.templateStore != nil {
		template := &models.Template{
			TemplateId:  templateId,
			UserId:      userId,
			Name:        fileName,
			Description: description,
			FileName:    fileName,           // 原始文件名
			FilePath:    templateFileName,   // guid.扩展名
			FileSize:    written,
		}
		if err := t.templateStore.CreateTemplate(template); err != nil {
			t.logger.Error(fmt.Sprintf("[TemplateService] 保存模板信息到数据库失败: %v", err))
		}
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 模板已保存: userId=%s, fileName=%s, templateId=%s", userId, fileName, templateId))
	return nil
}

// ListTemplates 获取用户的模板列表
func (t *TemplateService) ListTemplates(userId string) ([]models.TemplateInfo, error) {
	if t.templateStore == nil {
		return nil, fmt.Errorf("模板存储未初始化")
	}

	templates, err := t.templateStore.ListTemplates(userId)
	if err != nil {
		return nil, fmt.Errorf("获取模板列表失败: %w", err)
	}

	result := make([]models.TemplateInfo, 0, len(templates))
	for _, tmpl := range templates {
		// 检查文件是否存在
		filePath := filepath.Join(t.templatesDir, tmpl.FilePath)
		if _, err := os.Stat(filePath); err == nil {
			result = append(result, models.TemplateInfo{
				TemplateId:  tmpl.TemplateId,
				Name:        tmpl.Name,
				Description: tmpl.Description,
				FileName:    tmpl.FileName,
				Size:        tmpl.FileSize,
				UploadedAt:  tmpl.CreatedAt,
			})
		}
	}

	return result, nil
}

// GetTemplate 获取用户的第一个模板信息
func (t *TemplateService) GetTemplate(userId string) (*models.TemplateInfo, error) {
	templates, err := t.ListTemplates(userId)
	if err != nil {
		return nil, err
	}
	if len(templates) == 0 {
		return nil, nil
	}
	return &templates[0], nil
}

// HasTemplate 检查用户是否有模板
func (t *TemplateService) HasTemplate(userId string) bool {
	templates, _ := t.ListTemplates(userId)
	return len(templates) > 0
}

// GetTemplatePath 获取用户模板文件的完整路径
func (t *TemplateService) GetTemplatePath(userId string) string {
	if t.templateStore == nil {
		return ""
	}

	templates, err := t.templateStore.ListTemplates(userId)
	if err != nil || len(templates) == 0 {
		return ""
	}

	// 返回第一个模板的完整路径
	filePath := filepath.Join(t.templatesDir, templates[0].FilePath)
	if _, err := os.Stat(filePath); err == nil {
		return filePath
	}

	return ""
}

// DeleteTemplate 删除用户的指定模板
func (t *TemplateService) DeleteTemplate(userId, templateId string) error {
	if t.templateStore == nil {
		return fmt.Errorf("模板存储未初始化")
	}

	// 获取模板信息
	tmpl, err := t.templateStore.GetTemplate(userId, templateId)
	if err != nil {
		return fmt.Errorf("查询模板失败: %w", err)
	}
	if tmpl == nil {
		return fmt.Errorf("模板不存在")
	}

	// 删除文件
	filePath := filepath.Join(t.templatesDir, tmpl.FilePath)
	if err := os.Remove(filePath); err != nil && !os.IsNotExist(err) {
		t.logger.Error(fmt.Sprintf("[TemplateService] 删除模板文件失败: %v", err))
	}

	// 删除数据库记录
	if err := t.templateStore.DeleteTemplate(userId, templateId); err != nil {
		return fmt.Errorf("删除模板记录失败: %w", err)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 模板已删除: userId=%s, templateId=%s", userId, templateId))
	return nil
}

// DeleteAllTemplates 删除用户的所有模板
func (t *TemplateService) DeleteAllTemplates(userId string) error {
	if t.templateStore == nil {
		return fmt.Errorf("模板存储未初始化")
	}

	// 获取用户所有模板
	templates, err := t.templateStore.ListTemplates(userId)
	if err != nil {
		return fmt.Errorf("获取模板列表失败: %w", err)
	}

	// 删除文件
	for _, tmpl := range templates {
		filePath := filepath.Join(t.templatesDir, tmpl.FilePath)
		if err := os.Remove(filePath); err != nil && !os.IsNotExist(err) {
			t.logger.Error(fmt.Sprintf("[TemplateService] 删除模板文件失败: %v", err))
		}
	}

	// 删除数据库记录
	if err := t.templateStore.DeleteTemplatesByUser(userId); err != nil {
		return fmt.Errorf("删除模板记录失败: %w", err)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 用户所有模板已删除: userId=%s", userId))
	return nil
}

// ==================== 工作空间初始化 ====================

// CheckWorkspaceInit 检查工作空间是否已初始化
func (t *TemplateService) CheckWorkspaceInit(workspacePath string) bool {
	initedPath := filepath.Join(workspacePath, ".inited")
	_, err := os.Stat(initedPath)
	return err == nil
}

// GetInitStatus 获取初始化任务状态
func (t *TemplateService) GetInitStatus(sessionId string) *models.InitStatus {
	if val, ok := t.tasks.Load(sessionId); ok {
		return val.(*models.InitStatus)
	}
	return nil
}

// GetWorkspaceInitStatus 获取工作空间初始化状态（包括任务状态）
func (t *TemplateService) GetWorkspaceInitStatus(sessionId, workspacePath string) *models.WorkspaceInitStatus {
	isInited := t.CheckWorkspaceInit(workspacePath)
	task := t.GetInitStatus(sessionId)

	status := &models.WorkspaceInitStatus{
		IsInited: isInited,
	}

	if task != nil && (task.Status == "pending" || task.Status == "running") {
		status.HasRunningTask = true
		status.RunningTask = task
	}

	return status
}

// StartInitTask 启动初始化任务
func (t *TemplateService) StartInitTask(sessionId, userId, workspacePath string) error {
	if existing := t.GetInitStatus(sessionId); existing != nil && (existing.Status == "pending" || existing.Status == "running") {
		return fmt.Errorf("已有初始化任务正在运行")
	}

	if !t.HasTemplate(userId) {
		return fmt.Errorf("用户未上传模板")
	}

	now := time.Now()
	task := &models.InitStatus{
		TaskId:    sessionId,
		SessionId: sessionId,
		Status:    "pending",
		Steps:     []models.InitStep{},
		CreatedAt: now,
	}
	t.tasks.Store(sessionId, task)

	go t.runInitTask(sessionId, userId, workspacePath)

	t.logger.Info(fmt.Sprintf("[TemplateService] 初始化任务已启动: sessionId=%s", sessionId))
	return nil
}

// RunInitTaskWithSSE 启动初始化任务并通过回调推送步骤事件
func (t *TemplateService) RunInitTaskWithSSE(sessionId, userId, workspacePath string, onStep func(interfaces.InitStepEvent)) error {
	if existing := t.GetInitStatus(sessionId); existing != nil && (existing.Status == "pending" || existing.Status == "running") {
		return fmt.Errorf("已有初始化任务正在运行")
	}

	if !t.HasTemplate(userId) {
		return fmt.Errorf("用户未上传模板")
	}

	now := time.Now()
	task := &models.InitStatus{
		TaskId:    sessionId,
		SessionId: sessionId,
		Status:    "pending",
		Steps:     []models.InitStep{},
		CreatedAt: now,
	}
	t.tasks.Store(sessionId, task)

	t.stepCallbacks.Store(sessionId, onStep)

	go func() {
		defer t.stepCallbacks.Delete(sessionId)
		t.runInitTask(sessionId, userId, workspacePath)
	}()

	t.logger.Info(fmt.Sprintf("[TemplateService] SSE 初始化任务已启动: sessionId=%s", sessionId))
	return nil
}

// emitStep 发射步骤事件
func (t *TemplateService) emitStep(sessionId, step, status, message, errMsg string) {
	task := t.GetInitStatus(sessionId)
	if task == nil {
		return
	}

	// 加锁保护数据访问
	task.Mu.Lock()

	now := time.Now()
	initStep := models.InitStep{
		Step:      step,
		Status:    status,
		Message:   message,
		Error:     errMsg,
		Timestamp: now,
	}

	found := false
	for i, s := range task.Steps {
		if s.Step == step {
			task.Steps[i] = initStep
			found = true
			break
		}
	}
	if !found {
		task.Steps = append(task.Steps, initStep)
	}

	task.Mu.Unlock()

	if cb, ok := t.stepCallbacks.Load(sessionId); ok {
		event := interfaces.InitStepEvent{
			Step:      step,
			Status:    status,
			Message:   message,
			Error:     errMsg,
			Timestamp: now.Format(time.RFC3339),
		}
		cb.(func(interfaces.InitStepEvent))(event)
	}
}

// runInitTask 执行初始化任务（异步）
func (t *TemplateService) runInitTask(sessionId, userId, workspacePath string) {
	task := t.GetInitStatus(sessionId)
	if task == nil {
		return
	}

	task.Mu.Lock()
	task.Status = "running"
	task.Mu.Unlock()

	t.logger.Info("[TemplateService] ========== 开始执行初始化任务 ==========")

	// 1. 解压模板到工作空间
	templatePath := t.GetTemplatePath(userId)
	if templatePath == "" {
		t.emitStep(sessionId, "解压模板", "failed", "", "未找到模板文件")
		t.failTask(sessionId, "未找到模板文件")
		return
	}

	t.emitStep(sessionId, "解压模板", "running", "正在解压模板文件...", "")

	if err := t.extractTemplate(templatePath, workspacePath); err != nil {
		t.emitStep(sessionId, "解压模板", "failed", "", err.Error())
		t.failTask(sessionId, fmt.Sprintf("解压模板失败: %v", err))
		return
	}
	t.emitStep(sessionId, "解压模板", "completed", "模板解压成功", "")

	// 2. 安装依赖
	packageManager := t.detectPackageManager(workspacePath)
	t.emitStep(sessionId, "安装依赖", "running", fmt.Sprintf("正在使用 %s 安装依赖...", packageManager), "")

	if err := t.installDependencies(workspacePath, packageManager); err != nil {
		t.emitStep(sessionId, "安装依赖", "failed", "", err.Error())
		// 清理工作空间中已解压的文件（保留 .git）
		t.emitStep(sessionId, "清理工作空间", "running", "正在清理工作空间...", "")
		t.cleanWorkspace(workspacePath)
		t.emitStep(sessionId, "清理工作空间", "completed", "工作空间已清理", "")
		t.failTask(sessionId, fmt.Sprintf("安装依赖失败: %v", err))
		return
	}
	t.emitStep(sessionId, "安装依赖", "completed", "依赖安装成功", "")

	// 3. 初始化 git
	t.emitStep(sessionId, "初始化 Git", "running", "正在初始化 git 仓库...", "")
	if err := t.initGitRepo(workspacePath); err != nil {
		t.emitStep(sessionId, "初始化 Git", "completed", "Git 初始化跳过（非关键步骤）", "")
	} else {
		t.emitStep(sessionId, "初始化 Git", "completed", "Git 仓库初始化成功", "")
	}

	// 4. 构建项目
	t.emitStep(sessionId, "构建项目", "running", "正在构建项目...", "")
	if err := t.buildProject(workspacePath, packageManager); err != nil {
		t.emitStep(sessionId, "构建项目", "completed", "构建跳过（非关键步骤）", "")
	} else {
		t.emitStep(sessionId, "构建项目", "completed", "项目构建成功", "")
	}

	// 5. 创建 .inited 文件
	t.emitStep(sessionId, "完成初始化", "running", "正在创建初始化标记...", "")
	if err := t.createInitedFile(workspacePath); err != nil {
		t.emitStep(sessionId, "完成初始化", "failed", "", err.Error())
		t.failTask(sessionId, fmt.Sprintf("创建初始化标记失败: %v", err))
		return
	}
	t.emitStep(sessionId, "完成初始化", "completed", "工作空间初始化完成", "")

	t.completeTask(sessionId)
	t.logger.Info("[TemplateService] ========== 初始化任务完成 ==========")
}

// extractTemplate 解压模板文件
func (t *TemplateService) extractTemplate(templatePath, workspacePath string) error {
	if _, err := os.Stat(templatePath); os.IsNotExist(err) {
		return fmt.Errorf("模板文件不存在: %s", templatePath)
	}

	if err := os.MkdirAll(workspacePath, 0755); err != nil {
		return fmt.Errorf("创建工作空间目录失败: %w", err)
	}

	ctx := context.Background()

	file, err := os.Open(templatePath)
	if err != nil {
		return fmt.Errorf("打开压缩文件失败: %w", err)
	}
	defer file.Close()

	format, stream, err := archives.Identify(ctx, filepath.Base(templatePath), file)
	if err != nil {
		return fmt.Errorf("识别压缩格式失败: %w", err)
	}

	if stream == nil {
		return fmt.Errorf("压缩流为空")
	}

	extractor, ok := format.(archives.Extractor)
	if !ok {
		return fmt.Errorf("不支持的压缩格式: %T", format)
	}

	fileCount := 0
	ctxWithTimeout, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	err = extractor.Extract(ctxWithTimeout, stream, func(ctx context.Context, f archives.FileInfo) error {
		select {
		case <-ctx.Done():
			return fmt.Errorf("解压超时")
		default:
		}
		fileCount++

		destPath := filepath.Join(workspacePath, f.NameInArchive)

		// 安全检查：确保目标路径在工作空间目录内（防止 Zip Slip 攻击）
		// 清理路径后检查前缀
		cleanDestPath := filepath.Clean(destPath)
		cleanWorkspacePath := filepath.Clean(workspacePath)
		if !strings.HasPrefix(cleanDestPath, cleanWorkspacePath+string(os.PathSeparator)) && cleanDestPath != cleanWorkspacePath {
			return fmt.Errorf("非法路径: %s (试图写入工作空间外)", f.NameInArchive)
		}

		if f.IsDir() {
			return os.MkdirAll(destPath, 0755)
		}

		parentDir := filepath.Dir(destPath)
		if err := os.MkdirAll(parentDir, 0755); err != nil {
			return err
		}

		readStream, err := f.Open()
		if err != nil {
			return err
		}
		defer readStream.Close()

		destFile, err := os.Create(destPath)
		if err != nil {
			return err
		}
		defer destFile.Close()

		if _, err := io.Copy(destFile, readStream); err != nil {
			return err
		}

		if f.Mode() != 0 {
			os.Chmod(destPath, f.Mode())
		}

		return nil
	})

	if err != nil {
		return fmt.Errorf("解压失败: %w", err)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 模板已解压完成: 共 %d 个文件", fileCount))
	return nil
}

// detectPackageManager 检测包管理器类型
func (t *TemplateService) detectPackageManager(workspacePath string) string {
	lockFiles := map[string]string{
		"bun.lockb":         "bun",
		"pnpm-lock.yaml":    "pnpm",
		"yarn.lock":         "yarn",
		"package-lock.json": "npm",
	}

	for lockFile, pm := range lockFiles {
		if _, err := os.Stat(filepath.Join(workspacePath, lockFile)); err == nil {
			return pm
		}
	}

	return "bun"
}

// installDependencies 安装依赖（5 分钟超时）
func (t *TemplateService) installDependencies(workspacePath, packageManager string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	var cmd *exec.Cmd

	switch packageManager {
	case "bun":
		cmd = exec.CommandContext(ctx, "bun", "install")
	case "pnpm":
		cmd = exec.CommandContext(ctx, "pnpm", "install")
	case "yarn":
		cmd = exec.CommandContext(ctx, "yarn", "install")
	case "npm":
		cmd = exec.CommandContext(ctx, "npm", "install")
	default:
		return fmt.Errorf("不支持的包管理器: %s", packageManager)
	}

	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if ctx.Err() == context.DeadlineExceeded {
		return fmt.Errorf("%s install 超时（超过 5 分钟）", packageManager)
	}
	if err != nil {
		return fmt.Errorf("%s install 失败: %s", packageManager, string(output))
	}

	return nil
}

// initGitRepo 初始化 git 仓库并创建初始提交
func (t *TemplateService) initGitRepo(workspacePath string) error {
	// git init
	cmd := exec.Command("git", "init")
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("git init 失败: %s", string(output))
	}

	// 配置 git 用户信息（如果已配置）
	// 必须在工作空间目录下执行 git config
	cfg := config.Get()
	if cfg.GitUserName != "" {
		cmd = exec.Command("git", "config", "user.name", cfg.GitUserName)
		cmd.Dir = workspacePath
		cmd.Run()
	}
	if cfg.GitEmail != "" {
		cmd = exec.Command("git", "config", "user.email", cfg.GitEmail)
		cmd.Dir = workspacePath
		cmd.Run()
	}

	// git add -A
	cmd = exec.Command("git", "add", "-A")
	cmd.Dir = workspacePath
	if output, err := cmd.CombinedOutput(); err != nil {
		t.logger.Warn(fmt.Sprintf("[TemplateService] git add 失败: %s", string(output)))
		return nil // 非关键错误，继续
	}

	// git commit -m "初始版本"
	cmd = exec.Command("git", "commit", "-m", "初始版本")
	cmd.Dir = workspacePath
	if output, err := cmd.CombinedOutput(); err != nil {
		t.logger.Warn(fmt.Sprintf("[TemplateService] git commit 失败（可能是空仓库）: %s", string(output)))
		return nil // 非关键错误，继续
	}

	t.logger.Info("[TemplateService] Git 仓库初始化完成并创建初始提交")
	return nil
}

// createInitedFile 创建 .inited 标记文件
func (t *TemplateService) createInitedFile(workspacePath string) error {
	initedPath := filepath.Join(workspacePath, ".inited")
	return os.WriteFile(initedPath, []byte("isInited=true\n"), 0644)
}

// buildProject 构建项目（10 分钟超时）
func (t *TemplateService) buildProject(workspacePath, packageManager string) error {
	packageJsonPath := filepath.Join(workspacePath, "package.json")
	if _, err := os.Stat(packageJsonPath); os.IsNotExist(err) {
		return nil
	}

	packageData, err := os.ReadFile(packageJsonPath)
	if err != nil {
		return fmt.Errorf("读取 package.json 失败: %w", err)
	}

	if !strings.Contains(string(packageData), "\"build\"") {
		return nil
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	var cmd *exec.Cmd

	switch packageManager {
	case "bun":
		cmd = exec.CommandContext(ctx, "bun", "run", "build")
	case "pnpm":
		cmd = exec.CommandContext(ctx, "pnpm", "run", "build")
	case "yarn":
		cmd = exec.CommandContext(ctx, "yarn", "build")
	case "npm":
		cmd = exec.CommandContext(ctx, "npm", "run", "build")
	default:
		return fmt.Errorf("不支持的包管理器: %s", packageManager)
	}

	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if ctx.Err() == context.DeadlineExceeded {
		return fmt.Errorf("构建超时（超过 10 分钟）")
	}
	if err != nil {
		return fmt.Errorf("构建失败: %s", string(output))
	}

	return nil
}

// cleanWorkspace 清理工作空间（保留 .git 目录）
func (t *TemplateService) cleanWorkspace(workspacePath string) {
	entries, err := os.ReadDir(workspacePath)
	if err != nil {
		t.logger.Warn(fmt.Sprintf("[TemplateService] 读取工作空间目录失败: %v", err))
		return
	}

	for _, entry := range entries {
		if entry.Name() == ".git" {
			continue
		}
		if err := os.RemoveAll(filepath.Join(workspacePath, entry.Name())); err != nil {
			t.logger.Warn(fmt.Sprintf("[TemplateService] 清理工作空间文件失败: %s, %v", entry.Name(), err))
		}
	}
}

// failTask 标记任务失败
func (t *TemplateService) failTask(sessionId, errMsg string) {
	task := t.GetInitStatus(sessionId)
	if task == nil {
		return
	}

	task.Mu.Lock()
	defer task.Mu.Unlock()

	now := time.Now()
	task.Status = "failed"
	task.Error = errMsg
	task.CompletedAt = &now
}

// completeTask 标记任务完成
func (t *TemplateService) completeTask(sessionId string) {
	task := t.GetInitStatus(sessionId)
	if task == nil {
		return
	}

	task.Mu.Lock()
	defer task.Mu.Unlock()

	now := time.Now()
	task.Status = "completed"
	task.CompletedAt = &now
}

// ==================== 辅助方法 ====================

// GetRootDir 获取根目录
func (t *TemplateService) GetRootDir() string {
	return t.rootDir
}

// GetUploadsDir 获取上传目录
func (t *TemplateService) GetUploadsDir() string {
	return t.uploadsDir
}

// GetTemplatesDir 获取模板目录
func (t *TemplateService) GetTemplatesDir() string {
	return t.templatesDir
}

// BuildProjectForSession 为指定会话构建项目
func (t *TemplateService) BuildProjectForSession(workspacePath, packageManager string) error {
	return t.buildProject(workspacePath, packageManager)
}

// HasRunningTask 检查是否有运行中的任务
func (t *TemplateService) HasRunningTask(sessionId string) bool {
	task := t.GetInitStatus(sessionId)
	return task != nil && (task.Status == "pending" || task.Status == "running")
}
