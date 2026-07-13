package interfaces

// IA2UIComponent UI 组件定义
type IA2UIComponent struct {
	// 组件 ID
	ID string `json:"id"`
	// 组件类型 (text, button, input, card, list, etc.)
	Type string `json:"type"`
	// 组件属性
	Props map[string]interface{} `json:"props,omitempty"`
	// 子组件
	Children []IA2UIComponent `json:"children,omitempty"`
	// 绑定的数据键
	DataKey string `json:"dataKey,omitempty"`
	// 事件绑定
	Events map[string]string `json:"events,omitempty"`
}
