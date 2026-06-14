module power-claw-bot/ai

go 1.25.0

require (
	github.com/Masterminds/squirrel v1.5.4
	github.com/firasdarwish/ore v0.7.0
	github.com/jmoiron/sqlx v1.4.0
	github.com/sashabaranov/go-openai v1.41.2
	power-claw-bot/common v0.0.0
)

require (
	github.com/google/jsonschema-go v0.4.3 // indirect
	github.com/lann/builder v0.0.0-20180802200727-47ae307949d0 // indirect
	github.com/lann/ps v0.0.0-20150810152359-62de8c46ede0 // indirect
	github.com/mattn/go-sqlite3 v1.14.44 // indirect
	github.com/modelcontextprotocol/go-sdk v1.6.1 // indirect
	github.com/pmezard/go-difflib v1.0.1-0.20181226105442-5d4384ee4fb2 // indirect
	github.com/segmentio/asm v1.1.3 // indirect
	github.com/segmentio/encoding v0.5.4 // indirect
	github.com/yosida95/uritemplate/v3 v3.0.2 // indirect
	golang.org/x/net v0.55.0 // indirect
	golang.org/x/oauth2 v0.36.0 // indirect
	golang.org/x/sys v0.45.0 // indirect
	power-claw-bot/env v0.0.0 // indirect
	power-claw-bot/node-manager v0.0.0 // indirect
	power-claw-bot/python-manager v0.0.0 // indirect
)

require (
	github.com/google/uuid v1.6.0
	github.com/robfig/cron/v3 v3.0.1
	power-claw-bot/mcps v0.0.0-00010101000000-000000000000
)

replace (
	power-claw-bot/common => ../common
	power-claw-bot/env => ../env
	power-claw-bot/mcps => ../mcps
	power-claw-bot/node-manager => ../node-manager
	power-claw-bot/python-manager => ../python-manager
)
