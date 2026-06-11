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

// ---------- MessageHookService 服务定义 ----------

const MessageHookServiceName = "hook.MessageHookService"

// MessageHookServiceServer 服务端接口
// gRPC 服务器需要实现此接口
type MessageHookServiceServer interface {
	// BeforeSessionMessage SessionMessage 运行前钩子
	BeforeSessionMessage(ctx context.Context, req *UserSessionContext) (*HookResponse, error)
	// AfterSessionMessage SessionMessage 运行后钩子
	AfterSessionMessage(ctx context.Context, req *UserSessionContext) (*HookResponse, error)
	// BeforeTool 工具调用前钩子
	BeforeTool(ctx context.Context, req *HookToolCallContext) (*HookResponse, error)
	// AfterTool 工具调用后钩子
	AfterTool(ctx context.Context, req *HookToolCallContext) (*HookResponse, error)
}

// MessageHookServiceClient 客户端接口
type MessageHookServiceClient interface {
	BeforeSessionMessage(ctx context.Context, req *UserSessionContext, opts ...grpc.CallOption) (*HookResponse, error)
	AfterSessionMessage(ctx context.Context, req *UserSessionContext, opts ...grpc.CallOption) (*HookResponse, error)
	BeforeTool(ctx context.Context, req *HookToolCallContext, opts ...grpc.CallOption) (*HookResponse, error)
	AfterTool(ctx context.Context, req *HookToolCallContext, opts ...grpc.CallOption) (*HookResponse, error)
}

// ---------- 客户端实现 ----------

type messageHookServiceClient struct {
	cc *grpc.ClientConn
}

// NewMessageHookServiceClient 创建 gRPC 客户端
func NewMessageHookServiceClient(cc *grpc.ClientConn) MessageHookServiceClient {
	return &messageHookServiceClient{cc}
}

func (c *messageHookServiceClient) BeforeSessionMessage(ctx context.Context, req *UserSessionContext, opts ...grpc.CallOption) (*HookResponse, error) {
	out := new(HookResponse)
	err := c.cc.Invoke(ctx, "/"+MessageHookServiceName+"/BeforeSessionMessage", req, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

func (c *messageHookServiceClient) AfterSessionMessage(ctx context.Context, req *UserSessionContext, opts ...grpc.CallOption) (*HookResponse, error) {
	out := new(HookResponse)
	err := c.cc.Invoke(ctx, "/"+MessageHookServiceName+"/AfterSessionMessage", req, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

func (c *messageHookServiceClient) BeforeTool(ctx context.Context, req *HookToolCallContext, opts ...grpc.CallOption) (*HookResponse, error) {
	out := new(HookResponse)
	err := c.cc.Invoke(ctx, "/"+MessageHookServiceName+"/BeforeTool", req, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

func (c *messageHookServiceClient) AfterTool(ctx context.Context, req *HookToolCallContext, opts ...grpc.CallOption) (*HookResponse, error) {
	out := new(HookResponse)
	err := c.cc.Invoke(ctx, "/"+MessageHookServiceName+"/AfterTool", req, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

// ---------- 服务注册 ----------

// _MessageHookService_Handler 服务方法处理器包装
type _MessageHookService_Handler struct {
	srv MessageHookServiceServer
}

// RegisterMessageHookServiceServer 注册 gRPC 服务到服务器
func RegisterMessageHookServiceServer(s *grpc.Server, srv MessageHookServiceServer) {
	s.RegisterService(&MessageHookService_ServiceDesc, srv)
}

// MessageHookService_ServiceDesc gRPC 服务描述符
var MessageHookService_ServiceDesc = grpc.ServiceDesc{
	ServiceName: MessageHookServiceName,
	HandlerType: (*MessageHookServiceServer)(nil),
	Methods: []grpc.MethodDesc{
		{
			MethodName: "BeforeSessionMessage",
			Handler:    _messageHookService_BeforeSessionMessage_Handler,
		},
		{
			MethodName: "AfterSessionMessage",
			Handler:    _messageHookService_AfterSessionMessage_Handler,
		},
		{
			MethodName: "BeforeTool",
			Handler:    _messageHookService_BeforeTool_Handler,
		},
		{
			MethodName: "AfterTool",
			Handler:    _messageHookService_AfterTool_Handler,
		},
	},
}

func _messageHookService_BeforeSessionMessage_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(UserSessionContext)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(MessageHookServiceServer).BeforeSessionMessage(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: "/" + MessageHookServiceName + "/BeforeSessionMessage",
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(MessageHookServiceServer).BeforeSessionMessage(ctx, req.(*UserSessionContext))
	}
	return interceptor(ctx, in, info, handler)
}

func _messageHookService_AfterSessionMessage_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(UserSessionContext)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(MessageHookServiceServer).AfterSessionMessage(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: "/" + MessageHookServiceName + "/AfterSessionMessage",
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(MessageHookServiceServer).AfterSessionMessage(ctx, req.(*UserSessionContext))
	}
	return interceptor(ctx, in, info, handler)
}

func _messageHookService_BeforeTool_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(HookToolCallContext)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(MessageHookServiceServer).BeforeTool(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: "/" + MessageHookServiceName + "/BeforeTool",
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(MessageHookServiceServer).BeforeTool(ctx, req.(*HookToolCallContext))
	}
	return interceptor(ctx, in, info, handler)
}

func _messageHookService_AfterTool_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(HookToolCallContext)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(MessageHookServiceServer).AfterTool(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: "/" + MessageHookServiceName + "/AfterTool",
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(MessageHookServiceServer).AfterTool(ctx, req.(*HookToolCallContext))
	}
	return interceptor(ctx, in, info, handler)
}

// ---------- TenantHookService 服务定义 ----------

const TenantHookServiceName = "hook.TenantHookService"

// TenantHookServiceServer 租户钩子服务端接口
type TenantHookServiceServer interface {
	// Authenticate 验证租户 token 并返回用户信息
	Authenticate(ctx context.Context, req *AuthenticateRequest) (*AuthenticateResponse, error)
}

// TenantHookServiceClient 租户钩子客户端接口
type TenantHookServiceClient interface {
	Authenticate(ctx context.Context, req *AuthenticateRequest, opts ...grpc.CallOption) (*AuthenticateResponse, error)
}

// ---------- TenantHookService 客户端实现 ----------

type tenantHookServiceClient struct {
	cc *grpc.ClientConn
}

// NewTenantHookServiceClient 创建租户钩子 gRPC 客户端
func NewTenantHookServiceClient(cc *grpc.ClientConn) TenantHookServiceClient {
	return &tenantHookServiceClient{cc}
}

func (c *tenantHookServiceClient) Authenticate(ctx context.Context, req *AuthenticateRequest, opts ...grpc.CallOption) (*AuthenticateResponse, error) {
	out := new(AuthenticateResponse)
	err := c.cc.Invoke(ctx, "/"+TenantHookServiceName+"/Authenticate", req, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

// ---------- TenantHookService 服务注册 ----------

// _TenantHookService_Handler 服务方法处理器包装
type _TenantHookService_Handler struct {
	srv TenantHookServiceServer
}

// RegisterTenantHookServiceServer 注册租户钩子 gRPC 服务到服务器
func RegisterTenantHookServiceServer(s *grpc.Server, srv TenantHookServiceServer) {
	s.RegisterService(&TenantHookService_ServiceDesc, srv)
}

// TenantHookService_ServiceDesc 租户钩子 gRPC 服务描述符
var TenantHookService_ServiceDesc = grpc.ServiceDesc{
	ServiceName: TenantHookServiceName,
	HandlerType: (*TenantHookServiceServer)(nil),
	Methods: []grpc.MethodDesc{
		{
			MethodName: "Authenticate",
			Handler:    _tenantHookService_Authenticate_Handler,
		},
	},
}

func _tenantHookService_Authenticate_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(AuthenticateRequest)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(TenantHookServiceServer).Authenticate(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: "/" + TenantHookServiceName + "/Authenticate",
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(TenantHookServiceServer).Authenticate(ctx, req.(*AuthenticateRequest))
	}
	return interceptor(ctx, in, info, handler)
}

// ---------- 转换工具 ----------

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
