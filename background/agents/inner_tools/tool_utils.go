package inner_tools

import (
	"fmt"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	serverids "power-claw-bot/common/serverIds"
	"reflect"
	"strings"
)

// ValidateWritePath 校验写入路径是否合法
// 规则：路径必须在用户会话的工作空间目录或白名单路径下，且不能包含路径逃逸（如 ../）
// 返回：解析后的绝对路径、是否合法、错误信息
func ValidateWritePath(context *interfaces.ToolCallContext, inputPath string) (string, bool, string) {
	// 检测路径逃逸：不允许包含 ..
	if strings.Contains(inputPath, "..") {
		return "", false, "路径中不允许包含 '..'，禁止路径逃逸操作"
	}

	// 解析为绝对路径
	resolvedPath := ResolvePath(context, inputPath)
	resolvedPath = filepath.Clean(resolvedPath)

	// 检查用户会话的工作空间目录（允许写入该目录下的任意层级）
	userSessionContext := context.Context.GetUserSessionContext()
	if userSessionContext != nil {
		userWorkspaceDir := userSessionContext.GetWorkspaceDir()
		if userWorkspaceDir != "" {
			absUserWorkspace, _ := filepath.Abs(userWorkspaceDir)
			if strings.HasPrefix(resolvedPath, absUserWorkspace+string(filepath.Separator)) || resolvedPath == absUserWorkspace {
				return resolvedPath, true, ""
			}
		}
	}

	// 检查白名单路径
	config := serverids.GetPowerClawConfig()
	if config != nil {
		fileAccessCfg := config.GetFileAccessConfig()
		for _, whitelistPath := range fileAccessCfg.WriteWhitelist {
			absWhitelist, _ := filepath.Abs(whitelistPath)
			if strings.HasPrefix(resolvedPath, absWhitelist+string(filepath.Separator)) || resolvedPath == absWhitelist {
				return resolvedPath, true, ""
			}
		}
	}

	return resolvedPath, false, "路径不在允许的范围内，只能写入工作空间目录或白名单路径"
}

// ResolvePath 路径解析：相对路径基于工作空间目录，绝对路径原样返回
func ResolvePath(context *interfaces.ToolCallContext, inputPath string) string {
	if filepath.IsAbs(inputPath) {
		return inputPath
	}
	workspaceDir := context.Context.GetWorkspaceDir()
	if workspaceDir != "" {
		return filepath.Join(workspaceDir, inputPath)
	}
	return inputPath
}

// GetArg 泛型参数获取函数（用于自定义类型转换）
// args: 参数 map
// key: 参数键
// required: 是否为必需参数
// return: 参数值，是否存在，错误
func GetArg[T any](args map[string]interface{}, key string, required bool, defaultVal T) (T, bool, error) {
	var zero T = defaultVal

	// 检查参数是否存在
	v, ok := args[key]
	if !ok {
		if required {
			return zero, false, fmt.Errorf("缺少必要参数: %s", key)
		}
		return zero, false, nil
	}

	if v == nil {
		return zero, true, nil
	}

	// 尝试直接类型断言
	if result, ok := v.(T); ok {
		return result, true, nil
	}

	// 处理数值类型的特殊转换（int/float64 互转）
	result, err := convertValue[T](v, key)
	if err != nil {
		return zero, false, err
	}

	return result, true, nil
}

// convertValue 处理特殊类型转换
func convertValue[T any](v interface{}, key string) (T, error) {
	var zero T

	// 处理 nil 值的情况
	if v == nil {
		return zero, fmt.Errorf("参数 %s 的值为 nil，期望 %T", key, zero)
	}

	targetType := reflect.TypeOf(zero)
	sourceValue := reflect.ValueOf(v)

	// 如果源值类型和目标类型相同，直接返回
	if sourceValue.Type() == targetType {
		return v.(T), nil
	}

	// 处理数值类型转换
	switch targetType.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		// 目标是整数类型
		switch sourceValue.Kind() {
		case reflect.Float32, reflect.Float64:
			// 从浮点数转换
			intVal := int64(sourceValue.Float())
			if targetType.Kind() == reflect.Int {
				return any(int(intVal)).(T), nil
			}
			return any(intVal).(T), nil
		case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
			// 从整数转换
			intVal := sourceValue.Int()
			if targetType.Kind() == reflect.Int {
				return any(int(intVal)).(T), nil
			}
			return any(intVal).(T), nil
		}

	case reflect.Float32, reflect.Float64:
		// 目标是浮点数类型
		switch sourceValue.Kind() {
		case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
			// 从整数转换
			floatVal := float64(sourceValue.Int())
			if targetType.Kind() == reflect.Float32 {
				return any(float32(floatVal)).(T), nil
			}
			return any(floatVal).(T), nil
		case reflect.Float32, reflect.Float64:
			// 从浮点数转换
			floatVal := sourceValue.Float()
			if targetType.Kind() == reflect.Float32 {
				return any(float32(floatVal)).(T), nil
			}
			return any(floatVal).(T), nil
		}

	case reflect.String:
		// 目标是字符串类型
		if sourceValue.Kind() == reflect.String {
			return any(sourceValue.String()).(T), nil
		}

	case reflect.Bool:
		// 目标是布尔类型
		if sourceValue.Kind() == reflect.Bool {
			return any(sourceValue.Bool()).(T), nil
		}

	case reflect.Slice:
		// 目标是切片类型
		if sourceValue.Kind() == reflect.Slice {
			// 尝试直接转换
			if sourceValue.Type().ConvertibleTo(targetType) {
				return sourceValue.Convert(targetType).Interface().(T), nil
			}
			// 处理 []interface{} -> 具体类型切片（JSON 反序列化常见场景）
			if sourceValue.Type() == reflect.TypeOf([]interface{}{}) {
				elemType := targetType.Elem()
				newSlice := reflect.MakeSlice(targetType, sourceValue.Len(), sourceValue.Cap())
				for i := 0; i < sourceValue.Len(); i++ {
					elem := sourceValue.Index(i).Interface()
					converted := reflect.ValueOf(elem)
					if converted.Type().ConvertibleTo(elemType) {
						newSlice.Index(i).Set(converted.Convert(elemType))
					} else {
						return zero, fmt.Errorf("参数 %s 的第 %d 个元素无法从 %T 转换为 %s", key, i, elem, elemType.String())
					}
				}
				return newSlice.Interface().(T), nil
			}
		}
	}

	// 无法转换，返回类型错误
	return zero, fmt.Errorf("参数 %s 类型错误，期望 %s，实际 %T", key, targetType.String(), v)
}
