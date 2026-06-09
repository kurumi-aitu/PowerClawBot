package service

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"power-claw-bot/coding_agent_gateway/models"
	"power-claw-bot/common/interfaces"
	"strings"
	"sync"
	"time"

	"github.com/mholt/archives"
)

// TemplateService 模板管理服务
// 管理用户模板上传、工作空间初始化等功能
type TemplateService struct {
	logger        interfaces.ILogger
	baseDir       string // exe 所在目录
	usersDir      string // users 目录路径
	userService   *UserService // 用户服务
	tasks         sync.Map // 初始化任务状态 (sessionId -> *InitStatus)
	taskMutex     sync.Mutex
	stepCallbacks sync.Map // 步骤回调 (sessionId -> chan models.InitStep)
}

// InitStepEvent SSE 推送的步骤事件
type InitStepEvent struct {
	Step      string `json:"step"`
	Status    string `json:"status"`
	Message   string `json:"message,omitempty"`
	Error     string `json:"error,omitempty"`
	Timestamp string `json:"timestamp"`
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
// fileName: 原始文件名
// remark: 备注
// reader: 文件内容读取器
// 保存为 users/<userId>/temp<N>.<ext>
func (t *TemplateService) SaveTemplate(userId, fileName, remark string, reader io.Reader) error {
	// 创建用户目录
	userDir := filepath.Join(t.usersDir, userId)
	if err := os.MkdirAll(userDir, 0755); err != nil {
		return fmt.Errorf("创建用户目录失败: %w", err)
	}

	// 获取下一个可用的模板编号
	ext := filepath.Ext(fileName)
	nextNum := t.getNextTemplateNum(userDir)
	savedFileName := fmt.Sprintf("temp%d%s", nextNum, ext)
	templatePath := filepath.Join(userDir, savedFileName)

	file, err := os.Create(templatePath)
	if err != nil {
		return fmt.Errorf("创建模板文件失败: %w", err)
	}
	defer file.Close()

	if _, err := io.Copy(file, reader); err != nil {
		return fmt.Errorf("保存模板文件失败: %w", err)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 模板已保存: userId=%s, fileName=%s, savedAs=%s, remark=%s", userId, fileName, savedFileName, remark))

	// 保存模板元数据（备注信息）
	t.saveTemplateMeta(userId, savedFileName, remark)

	// 更新用户信息
	if t.userService != nil {
		if err := t.userService.UpdateUserTemplate(userId, savedFileName); err != nil {
			t.logger.Error(fmt.Sprintf("[TemplateService] 更新用户模板信息失败: %v", err))
		}
	}

	return nil
}

// TemplateMeta 模板元数据
type TemplateMeta struct {
	Remark string `json:"remark,omitempty"`
}

// saveTemplateMeta 保存模板元数据
func (t *TemplateService) saveTemplateMeta(userId, fileName, remark string) {
	if remark == "" {
		return
	}

	metaDir := filepath.Join(t.usersDir, userId, ".meta")
	os.MkdirAll(metaDir, 0755)

	metaPath := filepath.Join(metaDir, fileName+".json")
	data := TemplateMeta{Remark: remark}
	jsonData, _ := json.Marshal(data)
	os.WriteFile(metaPath, jsonData, 0644)
}

// loadTemplateMeta 加载模板元数据
func (t *TemplateService) loadTemplateMeta(userId, fileName string) *TemplateMeta {
	metaPath := filepath.Join(t.usersDir, userId, ".meta", fileName+".json")
	data, err := os.ReadFile(metaPath)
	if err != nil {
		return nil
	}

	var meta TemplateMeta
	if err := json.Unmarshal(data, &meta); err != nil {
		return nil
	}
	return &meta
}

// ListTemplates 获取用户的模板列表
func (t *TemplateService) ListTemplates(userId string) ([]models.TemplateInfo, error) {
	userDir := filepath.Join(t.usersDir, userId)

	// 检查目录是否存在
	if _, err := os.Stat(userDir); os.IsNotExist(err) {
		return nil, nil
	}

	entries, err := os.ReadDir(userDir)
	if err != nil {
		return nil, fmt.Errorf("读取用户目录失败: %w", err)
	}

	var templates []models.TemplateInfo
	validExts := map[string]bool{".zip": true, ".rar": true, ".7z": true, ".tar": true, ".gz": true, ".tgz": true}

	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}

		// 检查是否是 temp 开头的模板文件
		name := entry.Name()
		if !strings.HasPrefix(name, "temp") {
			continue
		}

		ext := filepath.Ext(name)
		if !validExts[ext] {
			continue
		}

		info, err := entry.Info()
		if err != nil {
			continue
		}

		// 加载模板备注
		meta := t.loadTemplateMeta(userId, name)

		templateInfo := models.TemplateInfo{
			FileName:   name,
			Size:       info.Size(),
			UploadedAt: info.ModTime(),
		}
		if meta != nil {
			templateInfo.Remark = meta.Remark
		}

		templates = append(templates, templateInfo)
	}

	return templates, nil
}

// GetTemplate 获取用户的第一个模板信息（兼容旧逻辑）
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

// GetTemplatePath 获取用户模板文件路径（返回第一个模板）
func (t *TemplateService) GetTemplatePath(userId string) string {
	userDir := filepath.Join(t.usersDir, userId)

	entries, err := os.ReadDir(userDir)
	if err != nil {
		return ""
	}

	validExts := map[string]bool{".zip": true, ".rar": true, ".7z": true, ".tar": true, ".gz": true, ".tgz": true}

	for _, entry := range entries {
		name := entry.Name()
		if strings.HasPrefix(name, "temp") && validExts[filepath.Ext(name)] {
			return filepath.Join(userDir, name)
		}
	}

	return ""
}

// DeleteTemplate 删除用户的指定模板
func (t *TemplateService) DeleteTemplate(userId, fileName string) error {
	templatePath := filepath.Join(t.usersDir, userId, fileName)
	if err := os.Remove(templatePath); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("删除模板失败: %w", err)
	}
	t.logger.Info(fmt.Sprintf("[TemplateService] 模板已删除: userId=%s, fileName=%s", userId, fileName))
	return nil
}

// DeleteAllTemplates 删除用户的所有模板
func (t *TemplateService) DeleteAllTemplates(userId string) error {
	userDir := filepath.Join(t.usersDir, userId)

	entries, err := os.ReadDir(userDir)
	if err != nil {
		return nil
	}

	validExts := map[string]bool{".zip": true, ".rar": true, ".7z": true, ".tar": true, ".gz": true, ".tgz": true}

	for _, entry := range entries {
		name := entry.Name()
		if strings.HasPrefix(name, "temp") && validExts[filepath.Ext(name)] {
			os.Remove(filepath.Join(userDir, name))
		}
	}

	return nil
}

// getNextTemplateNum 获取下一个模板编号
func (t *TemplateService) getNextTemplateNum(userDir string) int {
	maxNum := 0

	entries, err := os.ReadDir(userDir)
	if err != nil {
		return 1
	}

	validExts := map[string]bool{".zip": true, ".rar": true, ".7z": true, ".tar": true, ".gz": true, ".tgz": true}

	for _, entry := range entries {
		name := entry.Name()
		if !strings.HasPrefix(name, "temp") {
			continue
		}

		ext := filepath.Ext(name)
		if !validExts[ext] {
			continue
		}

		// 解析编号: temp1.zip -> 1
		numStr := strings.TrimPrefix(name, "temp")
		numStr = strings.TrimSuffix(numStr, ext)
		var num int
		fmt.Sscanf(numStr, "%d", &num)
		if num > maxNum {
			maxNum = num
		}
	}

	return maxNum + 1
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
		Steps:     []models.InitStep{},
		CreatedAt: now,
	}
	t.tasks.Store(sessionId, task)

	// 启动异步任务
	go t.runInitTask(sessionId, userId, workspacePath)

	t.logger.Info(fmt.Sprintf("[TemplateService] 初始化任务已启动: sessionId=%s", sessionId))
	return nil
}

// RunInitTaskWithSSE 启动初始化任务并通过回调推送步骤事件
// 用于 SSE 端点，同步启动任务并注册步骤回调
func (t *TemplateService) RunInitTaskWithSSE(sessionId, userId, workspacePath string, onStep func(InitStepEvent)) error {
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
		Steps:     []models.InitStep{},
		CreatedAt: now,
	}
	t.tasks.Store(sessionId, task)

	// 注册步骤回调
	t.stepCallbacks.Store(sessionId, onStep)

	// 启动异步任务
	go func() {
		defer t.stepCallbacks.Delete(sessionId)
		t.runInitTask(sessionId, userId, workspacePath)
	}()

	t.logger.Info(fmt.Sprintf("[TemplateService] SSE 初始化任务已启动: sessionId=%s", sessionId))
	return nil
}

// emitStep 发射步骤事件（更新任务状态并通知回调）
func (t *TemplateService) emitStep(sessionId, step, status, message, errMsg string) {
	task := t.GetInitStatus(sessionId)
	if task == nil {
		return
	}

	now := time.Now()
	initStep := models.InitStep{
		Step:      step,
		Status:    status,
		Message:   message,
		Error:     errMsg,
		Timestamp: now,
	}

	// 更新或追加步骤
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
	t.tasks.Store(sessionId, task)

	// 通知回调
	if cb, ok := t.stepCallbacks.Load(sessionId); ok {
		event := InitStepEvent{
			Step:      step,
			Status:    status,
			Message:   message,
			Error:     errMsg,
			Timestamp: now.Format(time.RFC3339),
		}
		cb.(func(InitStepEvent))(event)
	}
}

// runInitTask 执行初始化任务（异步）
func (t *TemplateService) runInitTask(sessionId, userId, workspacePath string) {
	// 更新任务状态为运行中
	task := t.GetInitStatus(sessionId)
	if task == nil {
		t.logger.Error("[TemplateService] 任务不存在: sessionId=" + sessionId)
		return
	}
	task.Status = "running"
	t.tasks.Store(sessionId, task)

	t.logger.Info("[TemplateService] ========== 开始执行初始化任务 ==========")
	t.logger.Info("[TemplateService] sessionId: " + sessionId)
	t.logger.Info("[TemplateService] userId: " + userId)
	t.logger.Info("[TemplateService] workspacePath: " + workspacePath)

	// 1. 解压模板到工作空间
	templatePath := t.GetTemplatePath(userId)
	if templatePath == "" {
		t.logger.Error("[TemplateService] 步骤 1/5 失败: 未找到模板文件")
		t.emitStep(sessionId, "解压模板", "failed", "", "未找到模板文件")
		t.failTask(sessionId, "未找到模板文件")
		return
	}

	t.logger.Info("[TemplateService] 步骤 1/5: 解压模板文件: " + templatePath)
	t.emitStep(sessionId, "解压模板", "running", "正在解压模板文件...", "")

	if err := t.extractTemplate(templatePath, workspacePath); err != nil {
		t.logger.Error("[TemplateService] 步骤 1/5 失败: " + err.Error())
		t.emitStep(sessionId, "解压模板", "failed", "", err.Error())
		t.failTask(sessionId, fmt.Sprintf("解压模板失败: %v", err))
		return
	}
	t.logger.Info("[TemplateService] 步骤 1/5 完成: 模板解压成功")
	t.emitStep(sessionId, "解压模板", "completed", "模板解压成功", "")

	// 2. 检测包管理器并安装依赖
	packageManager := t.detectPackageManager(workspacePath)
	t.logger.Info("[TemplateService] 步骤 2/5: 检测包管理器: " + packageManager)

	// 保存包管理器信息到用户配置
	if t.userService != nil {
		if err := t.userService.UpdateSessionPackageManager(userId, sessionId, packageManager); err != nil {
			t.logger.Warn("[TemplateService] 保存包管理器信息失败: " + err.Error())
		}
	}

	t.logger.Info("[TemplateService] 步骤 2/5: 安装依赖 (" + packageManager + ")")
	t.emitStep(sessionId, "安装依赖", "running", fmt.Sprintf("正在使用 %s 安装依赖...", packageManager), "")

	if err := t.installDependencies(workspacePath, packageManager); err != nil {
		t.logger.Error("[TemplateService] 步骤 2/5 失败: " + err.Error())
		t.emitStep(sessionId, "安装依赖", "failed", "", err.Error())
		t.cleanWorkspace(workspacePath)
		t.failTask(sessionId, fmt.Sprintf("安装依赖失败: %v", err))
		return
	}
	t.logger.Info("[TemplateService] 步骤 2/5 完成: 依赖安装成功")
	t.emitStep(sessionId, "安装依赖", "completed", "依赖安装成功", "")

	// 3. 初始化 git 仓库
	t.logger.Info("[TemplateService] 步骤 3/5: 初始化 git 仓库")
	t.emitStep(sessionId, "初始化 Git", "running", "正在初始化 git 仓库...", "")

	if err := t.initGitRepo(workspacePath); err != nil {
		t.logger.Warn("[TemplateService] 步骤 3/5 警告: git 初始化失败，但继续执行: " + err.Error())
		t.emitStep(sessionId, "初始化 Git", "completed", "Git 初始化跳过（非关键步骤）", "")
	} else {
		t.logger.Info("[TemplateService] 步骤 3/5 完成: git 仓库初始化成功")
		t.emitStep(sessionId, "初始化 Git", "completed", "Git 仓库初始化成功", "")
	}

	// 4. 构建项目
	t.logger.Info("[TemplateService] 步骤 4/5: 构建项目")
	t.emitStep(sessionId, "构建项目", "running", "正在构建项目...", "")

	if err := t.buildProject(workspacePath, packageManager); err != nil {
		t.logger.Warn("[TemplateService] 步骤 4/5 警告: 构建失败，但继续执行: " + err.Error())
		t.emitStep(sessionId, "构建项目", "completed", "构建跳过（非关键步骤）", "")
	} else {
		t.logger.Info("[TemplateService] 步骤 4/5 完成: 项目构建成功")
		t.emitStep(sessionId, "构建项目", "completed", "项目构建成功", "")
	}

	// 5. 创建 .inited 文件
	t.logger.Info("[TemplateService] 步骤 5/5: 创建初始化标记文件")
	t.emitStep(sessionId, "完成初始化", "running", "正在创建初始化标记...", "")

	if err := t.createInitedFile(workspacePath); err != nil {
		t.logger.Error("[TemplateService] 步骤 5/5 失败: " + err.Error())
		t.emitStep(sessionId, "完成初始化", "failed", "", err.Error())
		t.failTask(sessionId, fmt.Sprintf("创建初始化标记失败: %v", err))
		return
	}
	t.logger.Info("[TemplateService] 步骤 5/5 完成: 初始化标记创建成功")
	t.emitStep(sessionId, "完成初始化", "completed", "工作空间初始化完成", "")

	// 任务完成
	t.completeTask(sessionId)
	t.logger.Info("[TemplateService] ========== 初始化任务完成 ==========")
}

// extractTemplate 解压模板文件（支持 zip、rar、7z、tar 等格式）
func (t *TemplateService) extractTemplate(templatePath, workspacePath string) error {
	// 检查模板文件是否存在
	if _, err := os.Stat(templatePath); os.IsNotExist(err) {
		return fmt.Errorf("模板文件不存在: %s", templatePath)
	}

	// 确保工作空间目录存在
	if err := os.MkdirAll(workspacePath, 0755); err != nil {
		return fmt.Errorf("创建工作空间目录失败: %w", err)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 打开压缩文件: %s", templatePath))

	ctx := context.Background()

	// 打开压缩文件
	file, err := os.Open(templatePath)
	if err != nil {
		return fmt.Errorf("打开压缩文件失败: %w", err)
	}
	defer file.Close()

	// 识别压缩格式
	t.logger.Info(fmt.Sprintf("[TemplateService] 识别压缩格式..."))
	format, stream, err := archives.Identify(ctx, filepath.Base(templatePath), file)
	if err != nil {
		return fmt.Errorf("识别压缩格式失败: %w", err)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 压缩格式: %T", format))

	// 检查 stream 是否为 nil
	if stream == nil {
		return fmt.Errorf("压缩流为空")
	}

	// 检查是否支持解压
	extractor, ok := format.(archives.Extractor)
	if !ok {
		return fmt.Errorf("不支持的压缩格式: %T", format)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 格式支持解压: %v", ok))

	// 解压文件
	fileCount := 0
	t.logger.Info(fmt.Sprintf("[TemplateService] 开始解压文件..."))

	// 使用带超时的 context
	ctxWithTimeout, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	err = extractor.Extract(ctxWithTimeout, stream, func(ctx context.Context, f archives.FileInfo) error {
		// 检查 context 是否已取消
		select {
		case <-ctx.Done():
			return fmt.Errorf("解压超时")
		default:
		}
		fileCount++
		t.logger.Info(fmt.Sprintf("[TemplateService] 处理文件 (%d): %s (isDir=%v)", fileCount, f.NameInArchive, f.IsDir()))

		// 构建目标路径
		destPath := filepath.Join(workspacePath, f.NameInArchive)

		// 如果是目录，创建目录
		if f.IsDir() {
			t.logger.Info(fmt.Sprintf("[TemplateService] 创建目录: %s", destPath))
			return os.MkdirAll(destPath, 0755)
		}

		// 确保父目录存在
		parentDir := filepath.Dir(destPath)
		if err := os.MkdirAll(parentDir, 0755); err != nil {
			t.logger.Error(fmt.Sprintf("[TemplateService] 创建父目录失败: %s, error: %v", parentDir, err))
			return err
		}

		// 读取文件内容
		t.logger.Info(fmt.Sprintf("[TemplateService] 打开文件流: %s", f.NameInArchive))
		readStream, err := f.Open()
		if err != nil {
			t.logger.Error(fmt.Sprintf("[TemplateService] 打开文件流失败: %s, error: %v", f.NameInArchive, err))
			return fmt.Errorf("打开文件 %s 失败: %w", f.NameInArchive, err)
		}
		defer readStream.Close()

		// 创建目标文件
		t.logger.Info(fmt.Sprintf("[TemplateService] 创建目标文件: %s", destPath))
		destFile, err := os.Create(destPath)
		if err != nil {
			t.logger.Error(fmt.Sprintf("[TemplateService] 创建目标文件失败: %s, error: %v", destPath, err))
			return fmt.Errorf("创建文件 %s 失败: %w", destPath, err)
		}
		defer destFile.Close()

		// 复制内容
		t.logger.Info(fmt.Sprintf("[TemplateService] 复制文件内容: %s", f.NameInArchive))
		written, err := io.Copy(destFile, readStream)
		if err != nil {
			t.logger.Error(fmt.Sprintf("[TemplateService] 复制文件内容失败: %s, error: %v", f.NameInArchive, err))
			return fmt.Errorf("写入文件 %s 失败: %w", destPath, err)
		}

		// 保留文件权限
		if f.Mode() != 0 {
			os.Chmod(destPath, f.Mode())
		}

		t.logger.Info(fmt.Sprintf("[TemplateService] 文件解压完成: %s (%d bytes)", f.NameInArchive, written))
		return nil
	})

	if err != nil {
		t.logger.Error(fmt.Sprintf("[TemplateService] Extract 回调返回错误: %v", err))
	}

	if err != nil {
		return fmt.Errorf("解压失败: %w", err)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 模板已解压完成: 共 %d 个文件, %s -> %s", fileCount, templatePath, workspacePath))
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

	t.logger.Info(fmt.Sprintf("[TemplateService] 执行 bun install: %s", workspacePath))

	cmd := exec.Command("bun", "install")
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.logger.Error(fmt.Sprintf("[TemplateService] bun install 输出: %s", string(output)))
		return fmt.Errorf("bun install 失败: %s", string(output))
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] bun install 完成: %s", workspacePath))
	if len(output) > 0 {
		t.logger.Debug(fmt.Sprintf("[TemplateService] bun install 输出: %s", string(output)))
	}
	return nil
}

// initGitRepo 初始化 git 仓库
func (t *TemplateService) initGitRepo(workspacePath string) error {
	t.logger.Info("[TemplateService] 初始化 git 仓库: " + workspacePath)

	// 执行 git init
	cmd := exec.Command("git", "init")
	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("git init 失败: %s", string(output))
	}

	t.logger.Info("[TemplateService] git 仓库初始化成功")
	return nil
}

// createInitedFile 创建 .inited 标记文件
func (t *TemplateService) createInitedFile(workspacePath string) error {
	initedPath := filepath.Join(workspacePath, ".inited")
	content := "isInited=true\n"

	t.logger.Info(fmt.Sprintf("[TemplateService] 创建初始化标记文件: %s", initedPath))

	if err := os.WriteFile(initedPath, []byte(content), 0644); err != nil {
		return fmt.Errorf("创建 .inited 文件失败: %w", err)
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] 初始化标记文件创建成功"))
	return nil
}

// detectPackageManager 检测包管理器类型
// 根据工作目录中的锁文件判断使用的包管理器
func (t *TemplateService) detectPackageManager(workspacePath string) string {
	// 检查顺序：bun > pnpm > yarn > npm
	lockFiles := map[string]string{
		"bun.lockb":  "bun",
		"pnpm-lock.yaml": "pnpm",
		"yarn.lock":  "yarn",
		"package-lock.json": "npm",
	}

	for lockFile, pm := range lockFiles {
		if _, err := os.Stat(filepath.Join(workspacePath, lockFile)); err == nil {
			t.logger.Info("[TemplateService] 检测到包管理器: " + pm + " (锁文件: " + lockFile + ")")
			return pm
		}
	}

	// 默认使用 bun
	t.logger.Info("[TemplateService] 未检测到锁文件，默认使用 bun")
	return "bun"
}

// installDependencies 安装依赖
func (t *TemplateService) installDependencies(workspacePath, packageManager string) error {
	var cmd *exec.Cmd

	switch packageManager {
	case "bun":
		cmd = exec.Command("bun", "install")
	case "pnpm":
		cmd = exec.Command("pnpm", "install")
	case "yarn":
		cmd = exec.Command("yarn", "install")
	case "npm":
		cmd = exec.Command("npm", "install")
	default:
		return fmt.Errorf("不支持的包管理器: %s", packageManager)
	}

	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.logger.Error(fmt.Sprintf("[TemplateService] %s install 输出: %s", packageManager, string(output)))
		return fmt.Errorf("%s install 失败: %s", packageManager, string(output))
	}

	t.logger.Info(fmt.Sprintf("[TemplateService] %s install 完成", packageManager))
	return nil
}

// buildProject 构建项目
func (t *TemplateService) buildProject(workspacePath, packageManager string) error {
	// 检查是否有 build 脚本
	packageJsonPath := filepath.Join(workspacePath, "package.json")
	if _, err := os.Stat(packageJsonPath); os.IsNotExist(err) {
		t.logger.Info("[TemplateService] 未找到 package.json，跳过构建")
		return nil
	}

	// 读取 package.json 检查是否有 build 脚本
	packageData, err := os.ReadFile(packageJsonPath)
	if err != nil {
		return fmt.Errorf("读取 package.json 失败: %w", err)
	}

	// 简单检查是否包含 build 脚本
	if !containsBuildScript(string(packageData)) {
		t.logger.Info("[TemplateService] package.json 中未找到 build 脚本，跳过构建")
		return nil
	}

	var cmd *exec.Cmd

	switch packageManager {
	case "bun":
		cmd = exec.Command("bun", "run", "build")
	case "pnpm":
		cmd = exec.Command("pnpm", "run", "build")
	case "yarn":
		cmd = exec.Command("yarn", "build")
	case "npm":
		cmd = exec.Command("npm", "run", "build")
	default:
		return fmt.Errorf("不支持的包管理器: %s", packageManager)
	}

	cmd.Dir = workspacePath
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.logger.Error(fmt.Sprintf("[TemplateService] build 输出: %s", string(output)))
		return fmt.Errorf("构建失败: %s", string(output))
	}

	t.logger.Info("[TemplateService] 项目构建完成")
	return nil
}

// containsBuildScript 检查 package.json 是否包含 build 脚本
func containsBuildScript(content string) bool {
	// 简单的字符串检查
	return strings.Contains(content, "\"build\"")
}

// BuildProjectForSession 为指定会话构建项目
// 公开方法，供路由调用
func (t *TemplateService) BuildProjectForSession(workspacePath, packageManager string) error {
	t.logger.Info("[TemplateService] 开始构建项目: " + workspacePath + ", 包管理器: " + packageManager)
	return t.buildProject(workspacePath, packageManager)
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

// GetUsersDir 获取 users 目录路径
func (t *TemplateService) GetUsersDir() string {
	return t.usersDir
}

// GetUserDir 获取用户目录路径
func (t *TemplateService) GetUserDir(userId string) string {
	return filepath.Join(t.usersDir, userId)
}

// ListAllTemplates 列出所有用户的模板（管理员功能）
func (t *TemplateService) ListAllTemplates() ([]models.TemplateInfo, error) {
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
