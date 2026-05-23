module power-claw-bot/mcps

go 1.25.0

require (
	power-claw-bot/common v0.0.0
	power-claw-bot/env v0.0.0
)

require (
	github.com/firasdarwish/ore v0.7.0 // indirect
	github.com/google/uuid v1.6.0 // indirect
	golang.org/x/net v0.55.0 // indirect
	power-claw-bot/node-manager v0.0.0 // indirect
	power-claw-bot/python-manager v0.0.0 // indirect
)

replace (
	power-claw-bot/common => ../common
	power-claw-bot/env => ../env
	power-claw-bot/node-manager => ../node-manager
	power-claw-bot/python-manager => ../python-manager
)
