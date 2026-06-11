module power-claw-bot/hookers

go 1.25.0

require (
	github.com/firasdarwish/ore v0.7.0
	google.golang.org/grpc v1.65.0
	gopkg.in/yaml.v3 v3.0.1
	power-claw-bot/common v0.0.0
	power-claw-bot/hookers/proto v0.0.0
)

require (
	github.com/google/uuid v1.6.0 // indirect
	github.com/kr/pretty v0.3.1 // indirect
	github.com/rogpeppe/go-internal v1.10.0 // indirect
	golang.org/x/net v0.26.0 // indirect
	golang.org/x/sys v0.21.0 // indirect
	golang.org/x/text v0.16.0 // indirect
	google.golang.org/genproto/googleapis/rpc v0.0.0-20260519071638-aa98bba5eb94 // indirect
	google.golang.org/protobuf v1.36.11 // indirect
	gopkg.in/check.v1 v1.0.0-20201130134442-10cb98267c6c // indirect
)

replace power-claw-bot/common => ../common

replace power-claw-bot/hookers/proto => ../../hookers/message_hooks/proto

replace google.golang.org/genproto => google.golang.org/genproto v0.0.0-20260519071638-aa98bba5eb94

replace google.golang.org/genproto/googleapis/rpc => google.golang.org/genproto/googleapis/rpc v0.0.0-20260519071638-aa98bba5eb94
