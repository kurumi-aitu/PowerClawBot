package jsonrpc_transport

import "reflect"

// ParamData 参数数据
type ParamData struct {
	// 参数名称
	Name string
	// 参数索引
	Index int
	// 是否为可变参数
	IsVariadic bool
}

// HandlerFunc 处理函数数据
type HandlerFunc struct {
	// 处理函数
	Method reflect.Value
	// 路径
	Path string
	// 参数列表
	Params []ParamData
	// 是否为可变参数函数
	IsVariadic bool
}

// NewHandlerFunc 创建处理函数
func NewHandlerFunc(path string, method interface{}) *HandlerFunc {
	methodValue := reflect.ValueOf(method)
	methodType := methodValue.Type()
	isVariadic := methodType.IsVariadic()

	// 提取参数信息
	numIn := methodType.NumIn()
	params := make([]ParamData, numIn)
	for i := 0; i < numIn; i++ {
		paramType := methodType.In(i)
		paramName := paramType.Name()

		// 对于可变参数，类型名可能是空的，使用 "args" 作为默认名
		if i == numIn-1 && isVariadic {
			if paramName == "" {
				paramName = "args"
			}
		}

		params[i] = ParamData{
			Name:       paramName,
			Index:      i,
			IsVariadic: i == numIn-1 && isVariadic,
		}
	}

	return &HandlerFunc{
		Method:     methodValue,
		Path:       path,
		Params:     params,
		IsVariadic: isVariadic,
	}
}
