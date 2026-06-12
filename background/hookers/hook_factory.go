package hookers

import (
	"fmt"

	"power-claw-bot/common/interfaces"
)

// CreateMessageHooker 创建消息钩子实例
func CreateMessageHooker(reg *HookRegistration, logger interfaces.ILogger) (IMessageHooker, error) {
	switch reg.HookType {
	case HookTypeGrpc:
		return NewMessageGrpcHooker(reg, logger), nil
	default:
		return nil, fmt.Errorf("不支持的钩子类型: %s", reg.HookType)
	}
}

// CreateTenantHooker 创建租户钩子实例
func CreateTenantHooker(reg *HookRegistration, logger interfaces.ILogger) (ITenantHooker, error) {
	switch reg.HookType {
	case HookTypeGrpc:
		return NewTenantGrpcHooker(reg, logger), nil
	default:
		return nil, fmt.Errorf("不支持的钩子类型: %s", reg.HookType)
	}
}
