package hookers

import "fmt"

// HookFactory 钩子工厂函数类型
// 接收钩子注册信息，返回实现了 IHooker 接口的实例
type HookFactory func(reg *HookRegistration) (IHooker, error)

// hookFactories 已注册的钩子工厂映射表
var hookFactories = make(map[HookType]HookFactory)

// RegisterHookFactory 注册钩子工厂
// 各实现包通过 init() 函数调用此方法注册自己的工厂
func RegisterHookFactory(hookType HookType, factory HookFactory) {
	hookFactories[hookType] = factory
}

// CreateHooker 通过工厂创建钩子实例
func CreateHooker(reg *HookRegistration) (IHooker, error) {
	factory, ok := hookFactories[reg.HookType]
	if !ok {
		return nil, fmt.Errorf("未注册的钩子类型: %s", reg.HookType)
	}
	return factory(reg)
}

// GetRegisteredHookTypes 获取所有已注册的钩子类型
func GetRegisteredHookTypes() []HookType {
	types := make([]HookType, 0, len(hookFactories))
	for t := range hookFactories {
		types = append(types, t)
	}
	return types
}
