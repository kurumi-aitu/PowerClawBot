package proto

import (
	"context"
	"encoding/json"
	"fmt"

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

// ---------- HookRegistry 服务定义（服务端实现，客户端调用注册） ----------

const HookRegistryServiceName = "hook.HookRegistry"

// HookRegistryServer 服务端接口
// gRPC 服务器需要实现此接口
type HookRegistryServer interface {
	// Register 客户端注册（流式）
	Register(stream HookRegistry_RegisterServer) error
}

// HookRegistry_RegisterServer 注册流服务端
type HookRegistry_RegisterServer interface {
	Send(*RegisterResponse) error
	Recv() (*RegisterRequest, error)
	grpc.ServerStream
}

// HookRegistry_RegisterClient 注册流客户端
type HookRegistry_RegisterClient interface {
	Send(*RegisterRequest) error
	Recv() (*RegisterResponse, error)
	grpc.ClientStream
}

// HookRegistryClient 客户端接口
type HookRegistryClient interface {
	// Register 客户端注册
	Register(ctx context.Context, opts ...grpc.CallOption) (HookRegistry_RegisterClient, error)
}

// ---------- HookRegistry 客户端实现 ----------

type hookRegistryClient struct {
	cc *grpc.ClientConn
}

// NewHookRegistryClient 创建 HookRegistry 客户端
func NewHookRegistryClient(cc *grpc.ClientConn) HookRegistryClient {
	return &hookRegistryClient{cc}
}

func (c *hookRegistryClient) Register(ctx context.Context, opts ...grpc.CallOption) (HookRegistry_RegisterClient, error) {
	stream, err := c.cc.NewStream(ctx, &HookRegistry_ServiceDesc.Streams[0], "/"+HookRegistryServiceName+"/Register", opts...)
	if err != nil {
		return nil, err
	}
	x := &hookRegistryRegisterClient{stream}
	return x, nil
}

type hookRegistryRegisterClient struct {
	grpc.ClientStream
}

func (x *hookRegistryRegisterClient) Send(m *RegisterRequest) error {
	return x.ClientStream.SendMsg(m)
}

func (x *hookRegistryRegisterClient) Recv() (*RegisterResponse, error) {
	m := new(RegisterResponse)
	if err := x.ClientStream.RecvMsg(m); err != nil {
		return nil, err
	}
	return m, nil
}

// ---------- HookRegistry 服务注册 ----------

// RegisterHookRegistryServer 注册 HookRegistry 服务到服务器
func RegisterHookRegistryServer(s *grpc.Server, srv HookRegistryServer) {
	s.RegisterService(&HookRegistry_ServiceDesc, srv)
}

// HookRegistry_ServiceDesc HookRegistry 服务描述符
var HookRegistry_ServiceDesc = grpc.ServiceDesc{
	ServiceName: HookRegistryServiceName,
	HandlerType: (*HookRegistryServer)(nil),
	Methods:     []grpc.MethodDesc{},
	Streams: []grpc.StreamDesc{
		{
			StreamName:    "Register",
			Handler:       _hookRegistry_Register_Handler,
			ServerStreams: true,
			ClientStreams: true,
		},
	},
}

func _hookRegistry_Register_Handler(srv interface{}, stream grpc.ServerStream) error {
	return srv.(HookRegistryServer).Register(&hookRegistryRegisterServer{stream})
}

type hookRegistryRegisterServer struct {
	grpc.ServerStream
}

func (x *hookRegistryRegisterServer) Send(m *RegisterResponse) error {
	return x.ServerStream.SendMsg(m)
}

func (x *hookRegistryRegisterServer) Recv() (*RegisterRequest, error) {
	m := new(RegisterRequest)
	if err := x.ServerStream.RecvMsg(m); err != nil {
		return nil, err
	}
	return m, nil
}

// ---------- HookExecutor 服务定义（客户端实现，服务端调用执行） ----------

const HookExecutorServiceName = "hook.HookExecutor"

// HookExecutorClient 客户端接口
// 服务端通过此接口调用客户端执行钩子
type HookExecutorClient interface {
	// GetInfo 获取客户端信息
	GetInfo(ctx context.Context, in *GetInfoRequest, opts ...grpc.CallOption) (*GetInfoResponse, error)
	// ExecuteMessageHook 执行消息钩子方法
	ExecuteMessageHook(ctx context.Context, in *ExecuteMessageHookRequest, opts ...grpc.CallOption) (*ExecuteMessageHookResponse, error)
	// ExecuteTenantHook 执行租户钩子方法
	ExecuteTenantHook(ctx context.Context, in *ExecuteTenantHookRequest, opts ...grpc.CallOption) (*ExecuteTenantHookResponse, error)
}

// HookExecutorServer 服务端接口
// 客户端需要实现此接口
type HookExecutorServer interface {
	// GetInfo 获取客户端信息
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

// ---------- 类型转换工具 ----------

// FromGoUser 从 Go 结构体转换
func FromGoUser(id, username, role, tenantId string) User {
	return User{
		Id:       id,
		Username: username,
		Role:     role,
		TenantId: tenantId,
	}
}

// FromGoSessionContext 从 Go 结构体转换
func FromGoSessionContext(user User, message, sessionId, title string, tokensUsage int) *UserSessionContext {
	return &UserSessionContext{
		User:        user,
		Message:     message,
		SessionId:   sessionId,
		Title:       title,
		TokensUsage: tokensUsage,
	}
}

// FromGoToolContext 从 Go 结构体转换
func FromGoToolContext(toolName, args, result, sessionId, title string) *HookToolCallContext {
	return &HookToolCallContext{
		ToolName:  toolName,
		Args:      args,
		Result:    result,
		SessionId: sessionId,
		Title:     title,
	}
}

// FormatError 格式化错误信息
func FormatError(msg string, args ...interface{}) string {
	return fmt.Sprintf(msg, args...)
}
