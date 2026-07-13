module power-claw-bot/ai

go 1.25.0

require (
	github.com/Masterminds/squirrel v1.5.4 // indirect
	github.com/firasdarwish/ore v0.7.0
	github.com/jmoiron/sqlx v1.4.0 // indirect
	github.com/sashabaranov/go-openai v1.41.2
	power-claw-bot/common v0.0.0
)

require (
	github.com/google/uuid v1.6.0 // indirect
	github.com/lann/builder v0.0.0-20180802200727-47ae307949d0 // indirect
	github.com/lann/ps v0.0.0-20150810152359-62de8c46ede0 // indirect
)

replace (
	power-claw-bot/common => ../common
	power-claw-bot/env => ../env
	power-claw-bot/mcps => ../mcps
	power-claw-bot/node-manager => ../node-manager
	power-claw-bot/python-manager => ../python-manager
)
