package jsonrpc_transport

import (
	"encoding/json"
	"fmt"
	"reflect"
)

// prepareArgs 准备函数调用参数
func prepareArgs(handler *HandlerFunc, request JSONRPC) ([]reflect.Value, error) {
	methodType := handler.Method.Type()
	numIn := methodType.NumIn()
	isVariadic := methodType.IsVariadic()

	if request.Params == nil {
		// 没有参数，使用默认值
		return prepareDefaultArgs(methodType, numIn), nil
	}

	switch p := request.Params.(type) {
	case []interface{}:
		if isVariadic {
			return prepareVariadicArrayArgs(handler, p, methodType, numIn)
		}
		return prepareArrayArgs(handler, p, methodType, numIn)
	case map[string]interface{}:
		return prepareMapArgs(handler, p, methodType, numIn)
	default:
		return nil, NewRPCError(-32602, fmt.Sprintf("不支持的参数类型: %T", request.Params))
	}
}

// prepareDefaultArgs 准备默认参数（零值）
func prepareDefaultArgs(methodType reflect.Type, numIn int) []reflect.Value {
	args := make([]reflect.Value, numIn)
	for i := 0; i < numIn; i++ {
		args[i] = reflect.Zero(methodType.In(i))
	}
	return args
}

// convertParamValue 转换参数值到目标类型
// 当参数类型不匹配时，尝试使用 JSON 序列化/反序列化进行转换
func convertParamValue(paramValue reflect.Value, targetType reflect.Type) (reflect.Value, error) {
	// 处理零值（nil 参数）
	if !paramValue.IsValid() {
		// 返回目标类型的零值
		return reflect.Zero(targetType), nil
	}

	// 如果类型直接匹配，直接返回
	if paramValue.Type().AssignableTo(targetType) {
		return paramValue, nil
	}

	// 尝试使用 JSON 序列化/反序列化进行类型转换
	// 处理 map[string]interface{} -> 结构体
	// 处理 []interface{} -> 切片/数组
	if paramValue.Kind() == reflect.Map || paramValue.Kind() == reflect.Slice {
		// 序列化为 JSON
		jsonData, err := json.Marshal(paramValue.Interface())
		if err != nil {
			return reflect.Value{}, fmt.Errorf("JSON 序列化失败: %w", err)
		}

		// 创建目标类型的实例
		targetPtr := reflect.New(targetType)

		// 反序列化到目标类型
		if err := json.Unmarshal(jsonData, targetPtr.Interface()); err != nil {
			return reflect.Value{}, fmt.Errorf("JSON 反序列化失败: 期望类型 %s, 错误: %w", targetType, err)
		}

		return targetPtr.Elem(), nil
	}

	// 尝试类型转换
	if paramValue.Type().ConvertibleTo(targetType) {
		return paramValue.Convert(targetType), nil
	}

	return reflect.Value{}, fmt.Errorf("类型不匹配: 期望 %s, 实际 %s", targetType, paramValue.Type())
}

// prepareArrayArgs 准备数组参数（非可变参数函数）
func prepareArrayArgs(handler *HandlerFunc, params []interface{}, methodType reflect.Type, numIn int) ([]reflect.Value, error) {
	// 传入参数数量大于定义数量 -> 错误
	if len(params) > numIn {
		return nil, NewRPCError(-32602, fmt.Sprintf("参数数量过多: 期望最多 %d 个, 实际 %d 个", numIn, len(params)))
	}

	args := make([]reflect.Value, numIn)
	for i := 0; i < numIn; i++ {
		if i < len(params) {
			// 按位置匹配参数
			paramValue := reflect.ValueOf(params[i])
			paramType := methodType.In(i)

			// 尝试类型转换
			convertedValue, err := convertParamValue(paramValue, paramType)
			if err != nil {
				return nil, NewRPCError(-32602, fmt.Sprintf("参数 %d 转换失败: %s", i+1, err.Error()))
			}
			args[i] = convertedValue
		} else {
			// 参数不足，使用默认值
			args[i] = reflect.Zero(methodType.In(i))
		}
	}

	return args, nil
}

// prepareVariadicArrayArgs 准备可变参数数组参数
func prepareVariadicArrayArgs(handler *HandlerFunc, params []interface{}, methodType reflect.Type, numIn int) ([]reflect.Value, error) {
	// 可变参数索引
	variadicIndex := numIn - 1
	// 固定参数数量
	fixedNumIn := numIn - 1

	args := make([]reflect.Value, numIn)

	if len(params) > fixedNumIn {
		// 超过固定参数数量的部分作为可变参数
		for i := 0; i < fixedNumIn; i++ {
			paramValue := reflect.ValueOf(params[i])
			paramType := methodType.In(i)

			// 尝试类型转换
			convertedValue, err := convertParamValue(paramValue, paramType)
			if err != nil {
				return nil, NewRPCError(-32602, fmt.Sprintf("参数 %d 转换失败: %s", i+1, err.Error()))
			}
			args[i] = convertedValue
		}

		// 剩余参数作为可变参数
		variadicType := methodType.In(variadicIndex)
		variadicSlice := reflect.New(variadicType).Elem()
		// 获取切片元素类型
		sliceElementType := variadicType.Elem()

		for _, param := range params[fixedNumIn:] {
			paramValue := reflect.ValueOf(param)

			// 尝试类型转换
			convertedValue, err := convertParamValue(paramValue, sliceElementType)
			if err != nil {
				return nil, NewRPCError(-32602, fmt.Sprintf("可变参数转换失败: %s", err.Error()))
			}
			variadicSlice = reflect.Append(variadicSlice, convertedValue)
		}
		args[variadicIndex] = variadicSlice
	} else {
		// 传入参数数量 <= 固定参数数量
		for i := 0; i < fixedNumIn; i++ {
			if i < len(params) {
				paramValue := reflect.ValueOf(params[i])
				paramType := methodType.In(i)

				// 尝试类型转换
				convertedValue, err := convertParamValue(paramValue, paramType)
				if err != nil {
					return nil, NewRPCError(-32602, fmt.Sprintf("参数 %d 转换失败: %s", i+1, err.Error()))
				}
				args[i] = convertedValue
			} else {
				// 参数不足，使用默认值
				args[i] = reflect.Zero(methodType.In(i))
			}
		}

		// 可变参数使用空切片
		args[variadicIndex] = reflect.Zero(methodType.In(variadicIndex))
	}

	return args, nil
}

// prepareMapArgs 准备字典参数
func prepareMapArgs(handler *HandlerFunc, params map[string]interface{}, methodType reflect.Type, numIn int) ([]reflect.Value, error) {
	args := make([]reflect.Value, numIn)

	for i := 0; i < numIn; i++ {
		paramType := methodType.In(i)
		paramName := handler.Params[i].Name

		// 如果是可变参数，使用默认值（空切片）
		if handler.Params[i].IsVariadic {
			args[i] = reflect.Zero(paramType)
			continue
		}

		if val, exists := params[paramName]; exists {
			paramValue := reflect.ValueOf(val)

			// 尝试类型转换
			convertedValue, err := convertParamValue(paramValue, paramType)
			if err != nil {
				return nil, NewRPCError(-32602, fmt.Sprintf("参数 '%s' 转换失败: %s", paramName, err.Error()))
			}
			args[i] = convertedValue
		} else {
			// 参数缺失，使用默认值
			args[i] = reflect.Zero(paramType)
		}
	}

	return args, nil
}
