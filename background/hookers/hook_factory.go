package hookers

import "fmt"

// CreateMessageHooker 创建消息钩子实例
func CreateMessageHooker(reg *HookRegistration) (IMessageHooker, error) {
	switch reg.HookType {
	case HookTypeGrpc:
		return NewMessageGrpcHooker(reg), nil
	default:
		return nil, fmt.Errorf("不支持的钩子类型: %s", reg.HookType)
	}
}

// CreateTenantHooker 创建租户钩子实例
func CreateTenantHooker(reg *HookRegistration) (ITenantHooker, error) {
	switch reg.HookType {
	case HookTypeGrpc:
		return NewTenantGrpcHooker(reg), nil
	default:
		return nil, fmt.Errorf("不支持的钩子类型: %s", reg.HookType)
	}
}
