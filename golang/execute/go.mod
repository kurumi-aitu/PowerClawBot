module power-claw-bot/execute

go 1.22

require (
	github.com/firasdarwish/ore v0.7.0
	power-claw-bot/common v0.0.0
)

require (
	github.com/google/uuid v1.6.0 // indirect
	github.com/stretchr/testify v1.11.1 // indirect
)

replace (
	power-claw-bot/ai => ../ai
	power-claw-bot/common => ../common
	power-claw-bot/env => ../env
	power-claw-bot/mcps => ../mcps
	power-claw-bot/node-manager => ../node-manager
	power-claw-bot/python-manager => ../python-manager
)
