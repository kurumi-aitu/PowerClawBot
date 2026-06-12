package proto

import (
	"context"
	"encoding/json"

	"google.golang.org/grpc"
	"google.golang.org/grpc/encoding"
)

// JSONCodec gRPC JSON 编解码器
// 使用 JSON 替代 protobuf 二进制格式，避免依赖 protoc 工具链
type JSONCodec struct{}

func (JSONCodec) Marshal(v interface{}) ([]byte, error) {
	return json.Marshal(v)
}

func (JSONCodec) Unmarshal(data []byte, v interface{}) error {
	return json.Unmarshal(data, v)
}

func (JSONCodec) Name() string {
	return "json"
}

func init() {
	encoding.RegisterCodec(JSONCodec{})
}

// ---------- HookExecutor 服务定义（子模块实现，background 调用） ----------

const HookExecutorServiceName = "hook.HookExecutor"

// HookExecutorClient 客户端接口
// background 通过此接口调用子模块执行钩子
type HookExecutorClient interface {
	// GetInfo 获取服务端信息
	GetInfo(ctx context.Context, in *GetInfoRequest, opts ...grpc.CallOption) (*GetInfoResponse, error)
	// ExecuteMessageHook 执行消息钩子方法
	ExecuteMessageHook(ctx context.Context, in *ExecuteMessageHookRequest, opts ...grpc.CallOption) (*ExecuteMessageHookResponse, error)
	// ExecuteTenantHook 执行租户钩子方法
	ExecuteTenantHook(ctx context.Context, in *ExecuteTenantHookRequest, opts ...grpc.CallOption) (*ExecuteTenantHookResponse, error)
}

// HookExecutorServer 服务端接口
// 子模块需要实现此接口
type HookExecutorServer interface {
	// GetInfo 获取服务端信息
	GetInfo(ctx context.Context, in *GetInfoRequest) (*GetInfoResponse, error)
	// ExecuteMessageHook 执行消息钩子方法
	ExecuteMessageHook(ctx context.Context, in *ExecuteMessageHookRequest) (*ExecuteMessageHookResponse, error)
	// ExecuteTenantHook 执行租户钩子方法
	ExecuteTenantHook(ctx context.Context, in *ExecuteTenantHookRequest) (*ExecuteTenantHookResponse, error)
}

// ---------- HookExecutor 客户端实现 ----------

type hookExecutorClient struct {
	cc *grpc.ClientConn
}

// NewHookExecutorClient 创建 HookExecutor 客户端
func NewHookExecutorClient(cc *grpc.ClientConn) HookExecutorClient {
	return &hookExecutorClient{cc}
}

func (c *hookExecutorClient) GetInfo(ctx context.Context, in *GetInfoRequest, opts ...grpc.CallOption) (*GetInfoResponse, error) {
	out := new(GetInfoResponse)
	err := c.cc.Invoke(ctx, "/"+HookExecutorServiceName+"/GetInfo", in, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

func (c *hookExecutorClient) ExecuteMessageHook(ctx context.Context, in *ExecuteMessageHookRequest, opts ...grpc.CallOption) (*ExecuteMessageHookResponse, error) {
	out := new(ExecuteMessageHookResponse)
	err := c.cc.Invoke(ctx, "/"+HookExecutorServiceName+"/ExecuteMessageHook", in, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

func (c *hookExecutorClient) ExecuteTenantHook(ctx context.Context, in *ExecuteTenantHookRequest, opts ...grpc.CallOption) (*ExecuteTenantHookResponse, error) {
	out := new(ExecuteTenantHookResponse)
	err := c.cc.Invoke(ctx, "/"+HookExecutorServiceName+"/ExecuteTenantHook", in, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

// ---------- HookExecutor 服务注册 ----------

// RegisterHookExecutorServer 注册 HookExecutor 服务到服务器
func RegisterHookExecutorServer(s *grpc.Server, srv HookExecutorServer) {
	s.RegisterService(&HookExecutor_ServiceDesc, srv)
}

// HookExecutor_ServiceDesc HookExecutor 服务描述符
var HookExecutor_ServiceDesc = grpc.ServiceDesc{
	ServiceName: HookExecutorServiceName,
	HandlerType: (*HookExecutorServer)(nil),
	Methods: []grpc.MethodDesc{
		{
			MethodName: "GetInfo",
			Handler:    _hookExecutor_GetInfo_Handler,
		},
		{
			MethodName: "ExecuteMessageHook",
			Handler:    _hookExecutor_ExecuteMessageHook_Handler,
		},
		{
			MethodName: "ExecuteTenantHook",
			Handler:    _hookExecutor_ExecuteTenantHook_Handler,
		},
	},
	Streams: []grpc.StreamDesc{},
}

func _hookExecutor_GetInfo_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(GetInfoRequest)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(HookExecutorServer).GetInfo(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: "/" + HookExecutorServiceName + "/GetInfo",
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(HookExecutorServer).GetInfo(ctx, req.(*GetInfoRequest))
	}
	return interceptor(ctx, in, info, handler)
}

func _hookExecutor_ExecuteMessageHook_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(ExecuteMessageHookRequest)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(HookExecutorServer).ExecuteMessageHook(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: "/" + HookExecutorServiceName + "/ExecuteMessageHook",
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(HookExecutorServer).ExecuteMessageHook(ctx, req.(*ExecuteMessageHookRequest))
	}
	return interceptor(ctx, in, info, handler)
}

func _hookExecutor_ExecuteTenantHook_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(ExecuteTenantHookRequest)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(HookExecutorServer).ExecuteTenantHook(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: "/" + HookExecutorServiceName + "/ExecuteTenantHook",
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(HookExecutorServer).ExecuteTenantHook(ctx, req.(*ExecuteTenantHookRequest))
	}
	return interceptor(ctx, in, info, handler)
}
