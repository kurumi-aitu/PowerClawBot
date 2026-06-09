package service

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"sync"
	"time"
)

// SessionInfo 会话信息
type SessionInfo struct {
	// 包管理器类型 (npm, pnpm, yarn, bun)
	PackageManager string `json:"packageManager,omitempty"`
	// 预览地址
	PreviewURL string `json:"previewUrl,omitempty"`
	// 工作空间路径
	WorkspacePath string `json:"workspacePath,omitempty"`
	// 创建时间
	CreatedAt time.Time `json:"createdAt"`
}

// UserInfo 用户信息
type UserInfo struct {
	// 用户 ID
	UserId string `json:"userId"`
	// 用户名
	Username string `json:"username,omitempty"`
	// 模板文件名
	TemplateName string `json:"templateName,omitempty"`
	// 会话信息 (sessionId -> SessionInfo)
	Sessions map[string]*SessionInfo `json:"sessions,omitempty"`
	// 最后活跃时间
	LastActiveAt time.Time `json:"lastActiveAt"`
	// 创建时间
	CreatedAt time.Time `json:"createdAt"`
}

// UserData 用户数据存储结构
type UserData struct {
	// 用户列表 (userId -> UserInfo)
	Users map[string]*UserInfo `json:"users"`
}

// UserService 用户管理服务
// 管理用户信息的持久化存储
type UserService struct {
	logger    interfaces.ILogger
	usersDir  string // users 目录路径
	dataFile  string // users.json 文件路径
	data      *UserData
	mutex     sync.RWMutex
}

// NewUserService 创建用户服务实例
func NewUserService(logger interfaces.ILogger, baseDir string) *UserService {
	usersDir := filepath.Join(baseDir, "users")
	dataFile := filepath.Join(usersDir, "users.json")

	// 确保 users 目录存在
	os.MkdirAll(usersDir, 0755)

	s := &UserService{
		logger:   logger,
		usersDir: usersDir,
		dataFile: dataFile,
		data: &UserData{
			Users: make(map[string]*UserInfo),
		},
	}

	// 加载用户数据
	s.load()

	return s
}

// load 从文件加载用户数据
func (s *UserService) load() error {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	// 检查文件是否存在
	if _, err := os.Stat(s.dataFile); os.IsNotExist(err) {
		// 文件不存在，使用空数据
		s.logger.Info("[UserService] 用户数据文件不存在，将创建新文件")
		return nil
	}

	// 读取文件
	data, err := os.ReadFile(s.dataFile)
	if err != nil {
		return fmt.Errorf("读取用户数据文件失败: %w", err)
	}

	// 解析 JSON
	var userData UserData
	if err := json.Unmarshal(data, &userData); err != nil {
		return fmt.Errorf("解析用户数据失败: %w", err)
	}

	// 确保 Users map 已初始化
	if userData.Users == nil {
		userData.Users = make(map[string]*UserInfo)
	}

	s.data = &userData
	s.logger.Info(fmt.Sprintf("[UserService] 已加载 %d 个用户数据", len(s.data.Users)))
	return nil
}

// save 保存用户数据到文件
func (s *UserService) save() error {
	s.mutex.RLock()
	data, err := json.MarshalIndent(s.data, "", "  ")
	s.mutex.RUnlock()

	if err != nil {
		return fmt.Errorf("序列化用户数据失败: %w", err)
	}

	// 写入文件
	if err := os.WriteFile(s.dataFile, data, 0644); err != nil {
		return fmt.Errorf("写入用户数据文件失败: %w", err)
	}

	return nil
}

// GetUserInfo 获取用户信息
func (s *UserService) GetUserInfo(userId string) *UserInfo {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	return s.data.Users[userId]
}

// GetOrCreateUser 获取或创建用户
func (s *UserService) GetOrCreateUser(userId string) *UserInfo {
	s.mutex.Lock()
	defer s.mutex.Unlock()

	user, exists := s.data.Users[userId]
	if !exists {
		now := time.Now()
		user = &UserInfo{
			UserId:       userId,
			LastActiveAt: now,
			CreatedAt:    now,
		}
		s.data.Users[userId] = user
		// 异步保存
		go s.save()
	}

	return user
}

// UpdateUserTemplate 更新用户的模板信息
func (s *UserService) UpdateUserTemplate(userId, templateName string) error {
	s.mutex.Lock()

	user, exists := s.data.Users[userId]
	if !exists {
		now := time.Now()
		user = &UserInfo{
			UserId:       userId,
			LastActiveAt: now,
			CreatedAt:    now,
		}
		s.data.Users[userId] = user
	}

	user.TemplateName = templateName
	user.LastActiveAt = time.Now()

	s.mutex.Unlock()

	// 保存到文件
	return s.save()
}

// UpdateUserActive 更新用户最后活跃时间
func (s *UserService) UpdateUserActive(userId string) {
	s.mutex.Lock()

	user, exists := s.data.Users[userId]
	if !exists {
		now := time.Now()
		user = &UserInfo{
			UserId:       userId,
			LastActiveAt: now,
			CreatedAt:    now,
		}
		s.data.Users[userId] = user
	} else {
		user.LastActiveAt = time.Now()
	}

	s.mutex.Unlock()

	// 异步保存
	go s.save()
}

// HasTemplate 检查用户是否有模板
func (s *UserService) HasTemplate(userId string) bool {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	user, exists := s.data.Users[userId]
	if !exists {
		return false
	}

	return user.TemplateName != ""
}

// ListUsers 列出所有用户
func (s *UserService) ListUsers() []*UserInfo {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	users := make([]*UserInfo, 0, len(s.data.Users))
	for _, user := range s.data.Users {
		users = append(users, user)
	}

	return users
}

// DeleteUser 删除用户
func (s *UserService) DeleteUser(userId string) error {
	s.mutex.Lock()
	delete(s.data.Users, userId)
	s.mutex.Unlock()

	return s.save()
}

// GetUsersDir 获取用户目录路径
func (s *UserService) GetUsersDir() string {
	return s.usersDir
}

// GetUserDir 获取指定用户的目录路径
func (s *UserService) GetUserDir(userId string) string {
	return filepath.Join(s.usersDir, userId)
}

// GetSessionInfo 获取会话信息
func (s *UserService) GetSessionInfo(userId, sessionId string) *SessionInfo {
	s.mutex.RLock()
	defer s.mutex.RUnlock()

	user, exists := s.data.Users[userId]
	if !exists {
		return nil
	}

	if user.Sessions == nil {
		return nil
	}

	return user.Sessions[sessionId]
}

// UpdateSessionInfo 更新会话信息
func (s *UserService) UpdateSessionInfo(userId, sessionId string, info *SessionInfo) error {
	s.mutex.Lock()

	user, exists := s.data.Users[userId]
	if !exists {
		now := time.Now()
		user = &UserInfo{
			UserId:       userId,
			Sessions:     make(map[string]*SessionInfo),
			LastActiveAt: now,
			CreatedAt:    now,
		}
		s.data.Users[userId] = user
	}

	if user.Sessions == nil {
		user.Sessions = make(map[string]*SessionInfo)
	}

	info.CreatedAt = time.Now()
	user.Sessions[sessionId] = info
	user.LastActiveAt = time.Now()

	s.mutex.Unlock()

	return s.save()
}

// UpdateSessionPackageManager 更新会话的包管理器
func (s *UserService) UpdateSessionPackageManager(userId, sessionId, packageManager string) error {
	info := s.GetSessionInfo(userId, sessionId)
	if info == nil {
		info = &SessionInfo{
			PackageManager: packageManager,
		}
	} else {
		info.PackageManager = packageManager
	}

	return s.UpdateSessionInfo(userId, sessionId, info)
}

// UpdateSessionPreviewURL 更新会话的预览地址
func (s *UserService) UpdateSessionPreviewURL(userId, sessionId, previewURL string) error {
	info := s.GetSessionInfo(userId, sessionId)
	if info == nil {
		info = &SessionInfo{
			PreviewURL: previewURL,
		}
	} else {
		info.PreviewURL = previewURL
	}

	return s.UpdateSessionInfo(userId, sessionId, info)
}
