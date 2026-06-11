module power-claw-bot/hookers/tenant_login_grpc/cmd

go 1.25.0

require (
	google.golang.org/grpc v1.65.0
	power-claw-bot/hookers/proto v0.0.0
	power-claw-bot/hookers/tenant_hooks/tenant_login_grpc v0.0.0
)

require (
	golang.org/x/net v0.26.0 // indirect
	golang.org/x/sys v0.21.0 // indirect
	golang.org/x/text v0.16.0 // indirect
	google.golang.org/genproto/googleapis/rpc v0.0.0-20260519071638-aa98bba5eb94 // indirect
	google.golang.org/protobuf v1.36.11 // indirect
	gopkg.in/yaml.v3 v3.0.1 // indirect
)

replace power-claw-bot/hookers/tenant_hooks/tenant_login_grpc => ../

replace power-claw-bot/hookers/proto => ../../../message_hooks/proto
