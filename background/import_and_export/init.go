package import_and_export

import (
	"context"

	"github.com/firasdarwish/ore"

	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
)

// Register 将导入导出服务注册到 ore 容器
func Register() {
	ore.RegisterFunc[interfaces.IImportAndExportService](ore.Singleton, func(ctx context.Context) (interfaces.IImportAndExportService, context.Context) {
		return NewImportAndExportService(), ctx
	})
}

// ImportAndExportService 导入导出服务（组合导出和导入）
type ImportAndExportService struct {
	exportService *ExportService
	importService *ImportService
}

// NewImportAndExportService 创建导入导出服务实例
func NewImportAndExportService() *ImportAndExportService {
	config := serverids.GetPowerClawConfig()
	logger := serverids.GetLogger()
	agentManager := serverids.GetAgentManager()
	skillManager := serverids.GetSkillManager()
	toolManager := serverids.GetToolsManager()

	return &ImportAndExportService{
		exportService: NewExportService(config, logger, agentManager, skillManager, toolManager),
		importService: NewImportService(config, logger, agentManager, skillManager, toolManager),
	}
}

// ExportAgent 导出单个智能体（含关联资源）
func (s *ImportAndExportService) ExportAgent(agentName string) (*interfaces.ExportResult, error) {
	return s.exportService.ExportAgent(agentName)
}

// ExportGroup 导出智能体组（含组内所有智能体及关联资源）
func (s *ImportAndExportService) ExportGroup(groupName string) (*interfaces.ExportResult, error) {
	return s.exportService.ExportGroup(groupName)
}

// CheckConflicts 检查导入冲突
func (s *ImportAndExportService) CheckConflicts(zipPath string) (*interfaces.ConflictReport, error) {
	return s.importService.CheckConflicts(zipPath)
}

// Import 执行导入，通过回调函数通知进度
func (s *ImportAndExportService) Import(zipPath string, overwrite bool, callback interfaces.ImportProgressCallback) (*interfaces.ImportResult, error) {
	return s.importService.Import(zipPath, overwrite, callback)
}
