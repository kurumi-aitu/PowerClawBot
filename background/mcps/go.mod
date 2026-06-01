module power-claw-bot/mcps

go 1.25.0

require (
	github.com/modelcontextprotocol/go-sdk v1.6.1
	golang.org/x/net v0.55.0
	power-claw-bot/common v0.0.0
	power-claw-bot/env v0.0.0
)

require (
	github.com/firasdarwish/ore v0.7.0 // indirect
	github.com/google/jsonschema-go v0.4.3 // indirect
	github.com/google/uuid v1.6.0 // indirect
	github.com/segmentio/asm v1.1.3 // indirect
	github.com/segmentio/encoding v0.5.4 // indirect
	github.com/yosida95/uritemplate/v3 v3.0.2 // indirect
	golang.org/x/oauth2 v0.35.0 // indirect
	golang.org/x/sys v0.45.0 // indirect
	golang.org/x/tools v0.44.0 // indirect
	power-claw-bot/node-manager v0.0.0 // indirect
	power-claw-bot/python-manager v0.0.0 // indirect
)

replace (
	power-claw-bot/common => ../common
	power-claw-bot/env => ../env
	power-claw-bot/node-manager => ../node-manager
	power-claw-bot/python-manager => ../python-manager
)
