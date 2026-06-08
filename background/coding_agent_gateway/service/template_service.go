package service

import (
	"archive/zip"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/common/interfaces"
	"sync"
	"time"
)

// TemplateService 模板管理服务
// 管理用户模板上传、工作空间初始化等功能
type TemplateService struct {
	logger      interfaces.ILogger
	baseDir     string // exe 所在目录
	usersDir    string // users 目录路径
	userService *UserService // 用户服务
	tasks       sync.Map // 初始化任务状态 (sessionId -> *InitStatus)
	taskMutex   sync.Mutex
}

// NewTemplateService 创建模板服务实例
func NewTemplateService(logger interfaces.ILogger, baseDir string, userService *UserService) *TemplateService {
	usersDir := filepath.Join(baseDir, "users")
	// 确保 users 目录存在
	os.MkdirAll(usersDir, 0755)

	return &TemplateService{
		logger:      logger,
		baseDir:     baseDir,
		usersDir:    usersDir,
		userService: userService,
	}
}

// ==================== 模板管理 ====================

// SaveTemplate 保存用户上传的模板文件
// userId: 用户 ID
// fileName: 文件名
// reader: 文件内容读取器
func (t *TemplateService) SaveTemplate(userId, fileName string, reader io.Reader) error {
	// 创建用户目录
	userDir := filepath.Join(t.usersDir, userId)
	if err := os.MkdirAll(userDir, 0755); err != nil {
		return fmt.Errorf("创建用户目录失败: %w", err)
	}

	// 保存模板文件
	templatePath := filepath.Join(userDir, "template.rar")
	file, err := os.Create(templatePath)
	if err != nil {
		return fmt.Errorf("创建模板文件失败: %w", err)
	}
	defer file.Close()

	if _, err := io.Copy(file, reader); err != nil {
		return fmt.Errorf("保存模板文件失败: %w", err)
	}

	// 更新用户信息
	if t.userService != nil {
		if err := t.userService.UpdateUserTemplate(userId, fileName); err != nil {
			t.logger.Error(fmt.Sprintf("[TemplateService] 更新用户模板信息失败: %v", err))
		}
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 模板已保存: userId=%s, fileName=%s", userId, fileName))
	return nil
}

// GetTemplate 获取用户模板信息
func (t *TemplateService) GetTemplate(userId string) (*models.TemplateInfo, error) {
	templatePath := filepath.Join(t.usersDir, userId, "template.rar")
	info, err := os.Stat(templatePath)
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("获取模板信息失败: %w", err)
	}

	return &models.TemplateInfo{
		FileName:   "template.rar",
		Size:       info.Size(),
		UploadedAt: info.ModTime(),
	}, nil
}

// HasTemplate 检查用户是否有模板
func (t *TemplateService) HasTemplate(userId string) bool {
	templatePath := filepath.Join(t.usersDir, userId, "template.rar")
	_, err := os.Stat(templatePath)
	return err == nil
}

// DeleteTemplate 删除用户模板
func (t *TemplateService) DeleteTemplate(userId string) error {
	templatePath := filepath.Join(t.usersDir, userId, "template.rar")
	if err := os.Remove(templatePath); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("删除模板失败: %w", err)
	}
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
// sessionId: 会话 ID
// userId: 用户 ID（用于查找模板）
// workspacePath: 工作空间路径
func (t *TemplateService) StartInitTask(sessionId, userId, workspacePath string) error {
	// 检查是否已有运行中的任务
	if existing := t.GetInitStatus(sessionId); existing != nil && (existing.Status == "pending" || existing.Status == "running") {
		return fmt.Errorf("已有初始化任务正在运行")
	}

	// 检查用户是否有模板
	if !t.HasTemplate(userId) {
		return fmt.Errorf("用户未上传模板")
	}

	// 创建任务状态
	now := time.Now()
	task := &models.InitStatus{
		TaskId:    sessionId,
		SessionId: sessionId,
		Status:    "pending",
		CreatedAt: now,
	}
	t.tasks.Store(sessionId, task)

	// 启动异步任务
	go t.runInitTask(sessionId, userId, workspacePath)

	t.logger.Info(fmt.Sprintf("[TemplateService] 初始化任务已启动: sessionId=%s", sessionId))
	return nil
}

// runInitTask 执行初始化任务（异步）
func (t *TemplateService) runInitTask(sessionId, userId, workspacePath string) {
	// 更新任务状态为运行中
	task := t.GetInitStatus(sessionId)
	if task == nil {
		return
	}
	task.Status = "running"
	t.tasks.Store(sessionId, task)

	t.logger.Info(fmt.Sprintf("[TemplateService] 开始执行初始化任务: sessionId=%s", sessionId))

	// 1. 解压模板到工作空间
	templatePath := filepath.Join(t.usersDir, userId, "template.rar")
	if err := t.extractTemplate(templatePath, workspacePath); err != nil {
		t.failTask(sessionId, fmt.Sprintf("解压模板失败: %v", err))
		return
	}

	// 2. 运行 bun install
	if err := t.runBunInstall(workspacePath); err != nil {
		// 安装失败，删除解压的内容
		t.cleanWorkspace(workspacePath)
		t.failTask(sessionId, fmt.Sprintf("安装依赖失败: %v", err))
		return
	}

	// 3. 创建 .inited 文件
	if err := t.createInitedFile(workspacePath); err != nil {
		t.failTask(sessionId, fmt.Sprintf("创建初始化标记失败: %v", err))
		return
	}

	// 任务完成
	t.completeTask(sessionId)
}

// extractTemplate 解压模板文件
func (t *TemplateService) extractTemplate(templatePath, workspacePath string) error {
	// 确保工作空间目录存在
	if err := os.MkdirAll(workspacePath, 0755); err != nil {
		return fmt.Errorf("创建工作空间目录失败: %w", err)
	}

	// 使用 unrar 或 7z 解压 rar 文件
	// 尝试使用 unrar
	cmd := exec.Command("unrar", "x", "-o+", templatePath, workspacePath+"/")
	output, err := cmd.CombinedOutput()
	if err != nil {
		// 尝试使用 7z
		cmd = exec.Command("7z", "x", fmt.Sprintf("-o%s", workspacePath), "-y", templatePath)
		output, err = cmd.CombinedOutput()
		if err != nil {
			return fmt.Errorf("解压失败: %s, 请确保安装了 unrar 或 7z", string(output))
		}
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 模板已解压: %s -> %s", templatePath, workspacePath))
	return nil
}

// runBunInstall 运行 bun install 安装依赖
func (t *TemplateService) runBunInstall(workspacePath string) error {
	// 检查是否有 package.json
	packageJsonPath := filepath.Join(workspacePath, "package.json")
	if _, err := os.Stat(packageJsonPath); os.IsNotExist(err) {
		// 没有 package.json，跳过安装
		t.logger.Info("[TemplateService] 未找到 package.json，跳过 bun install")
		return nil
	}

	cmd := exec.Command("bun", "install")
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("bun install 失败: %s", string(output))
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] bun install 完成: %s", workspacePath))
	return nil
}

// createInitedFile 创建 .inited 标记文件
func (t *TemplateService) createInitedFile(workspacePath string) error {
	initedPath := filepath.Join(workspacePath, ".inited")
	content := "isInited=true\n"
	return os.WriteFile(initedPath, []byte(content), 0644)
}

// cleanWorkspace 清理工作空间（删除解压的内容）
func (t *TemplateService) cleanWorkspace(workspacePath string) {
	// 读取目录内容并删除
	entries, err := os.ReadDir(workspacePath)
	if err != nil {
		return
	}

	for _, entry := range entries {
		// 不删除 .git 目录
		if entry.Name() == ".git" {
			continue
		}
		path := filepath.Join(workspacePath, entry.Name())
		os.RemoveAll(path)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 工作空间已清理: %s", workspacePath))
}

// failTask 标记任务失败
func (t *TemplateService) failTask(sessionId, errMsg string) {
	task := t.GetInitStatus(sessionId)
	if task == nil {
		return
	}

	now := time.Now()
	task.Status = "failed"
	task.Error = errMsg
	task.CompletedAt = &now
	t.tasks.Store(sessionId, task)

	t.logger.Error(fmt.Sprintf("[TemplateService] 初始化任务失败: sessionId=%s, error=%s", sessionId, errMsg))
}

// completeTask 标记任务完成
func (t *TemplateService) completeTask(sessionId string) {
	task := t.GetInitStatus(sessionId)
	if task == nil {
		return
	}

	now := time.Now()
	task.Status = "completed"
	task.CompletedAt = &now
	t.tasks.Store(sessionId, task)

	t.logger.Info(fmt.Sprintf("[TemplateService] 初始化任务完成: sessionId=%s", sessionId))
}

// ==================== 辅助方法 ====================

// extractZip 解压 zip 文件（备用方案）
func (t *TemplateService) extractZip(zipPath, destPath string) error {
	r, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer r.Close()

	os.MkdirAll(destPath, 0755)

	for _, f := range r.File {
		path := filepath.Join(destPath, f.Name)

		if f.FileInfo().IsDir() {
			os.MkdirAll(path, f.FileInfo().Mode())
			continue
		}

		// 确保父目录存在
		os.MkdirAll(filepath.Dir(path), 0755)

		outFile, err := os.Create(path)
		if err != nil {
			return err
		}

		rc, err := f.Open()
		if err != nil {
			outFile.Close()
			return err
		}

		_, err = io.Copy(outFile, rc)
		rc.Close()
		outFile.Close()
		if err != nil {
			return err
		}
	}

	return nil
}

// GetUsersDir 获取 users 目录路径
func (t *TemplateService) GetUsersDir() string {
	return t.usersDir
}

// GetUserDir 获取用户目录路径
func (t *TemplateService) GetUserDir(userId string) string {
	return filepath.Join(t.usersDir, userId)
}

// ListTemplates 列出所有用户的模板（管理员功能）
func (t *TemplateService) ListTemplates() ([]models.TemplateInfo, error) {
	var templates []models.TemplateInfo

	entries, err := os.ReadDir(t.usersDir)
	if err != nil {
		return nil, err
	}

	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}

		templatePath := filepath.Join(t.usersDir, entry.Name(), "template.rar")
		info, err := os.Stat(templatePath)
		if err != nil {
			continue
		}

		templates = append(templates, models.TemplateInfo{
			FileName:   fmt.Sprintf("%s/template.rar", entry.Name()),
			Size:       info.Size(),
			UploadedAt: info.ModTime(),
		})
	}

	return templates, nil
}

// HasRunningTask 检查是否有运行中的任务
func (t *TemplateService) HasRunningTask(sessionId string) bool {
	task := t.GetInitStatus(sessionId)
	return task != nil && (task.Status == "pending" || task.Status == "running")
}
