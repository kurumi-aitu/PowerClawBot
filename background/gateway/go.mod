module power-claw-bot/gateway

go 1.25.0

require (
	github.com/Masterminds/squirrel v1.5.4
	github.com/firasdarwish/ore v0.7.0
	github.com/gin-contrib/cors v1.7.7
	github.com/gin-gonic/gin v1.12.0
	github.com/golang-jwt/jwt/v5 v5.3.1
	github.com/google/uuid v1.6.0
	github.com/gorilla/websocket v1.5.3
	github.com/jmoiron/sqlx v1.4.0
	github.com/tetratelabs/wazero v1.9.0
	golang.org/x/crypto v0.51.0
	power-claw-bot/ai v0.0.0-00010101000000-000000000000
	power-claw-bot/common v0.0.0
	power-claw-bot/embed v0.0.0-00010101000000-000000000000
	power-claw-bot/env v0.0.0
	power-claw-bot/execute v0.0.0
	power-claw-bot/hookers v0.0.0
	power-claw-bot/impls v0.0.0
	power-claw-bot/import_and_export v0.0.0
	power-claw-bot/jsonrpc_transport v0.0.0
	power-claw-bot/logger v0.0.0
	power-claw-bot/memory v0.0.0
	power-claw-bot/postgresql v0.0.0
	power-claw-bot/prompt v0.0.0-00010101000000-000000000000
	power-claw-bot/rag v0.0.0-00010101000000-000000000000
	power-claw-bot/repositories v0.0.0
	power-claw-bot/sqlite v0.0.0
	power-claw-bot/tasks v0.0.0
)

require (
	github.com/bytedance/gopkg v0.1.3 // indirect
	github.com/bytedance/sonic v1.15.0 // indirect
	github.com/bytedance/sonic/loader v0.5.0 // indirect
	github.com/cloudwego/base64x v0.1.6 // indirect
	github.com/gabriel-vasile/mimetype v1.4.12 // indirect
	github.com/gin-contrib/sse v1.1.0 // indirect
	github.com/go-playground/locales v0.14.1 // indirect
	github.com/go-playground/universal-translator v0.18.1 // indirect
	github.com/go-playground/validator/v10 v10.30.1 // indirect
	github.com/goccy/go-json v0.10.5 // indirect
	github.com/goccy/go-yaml v1.19.2 // indirect
	github.com/google/jsonschema-go v0.4.3 // indirect
	github.com/json-iterator/go v1.1.12 // indirect
	github.com/klauspost/cpuid/v2 v2.3.0 // indirect
	github.com/leodido/go-urn v1.4.0 // indirect
	github.com/mattn/go-isatty v0.0.22 // indirect
	github.com/modelcontextprotocol/go-sdk v1.6.1 // indirect
	github.com/modern-go/concurrent v0.0.0-20180306012644-bacd9c7ef1dd // indirect
	github.com/modern-go/reflect2 v1.0.2 // indirect
	github.com/pelletier/go-toml/v2 v2.3.1 // indirect
	github.com/quic-go/qpack v0.6.0 // indirect
	github.com/quic-go/quic-go v0.59.0 // indirect
	github.com/robfig/cron/v3 v3.0.1 // indirect
	github.com/sashabaranov/go-openai v1.41.2 // indirect
	github.com/segmentio/asm v1.1.3 // indirect
	github.com/segmentio/encoding v0.5.4 // indirect
	github.com/twitchyliquid64/golang-asm v0.15.1 // indirect
	github.com/ugorji/go/codec v1.3.1 // indirect
	github.com/yosida95/uritemplate/v3 v3.0.2 // indirect
	go.mongodb.org/mongo-driver/v2 v2.5.0 // indirect
	golang.org/x/arch v0.23.0 // indirect
	golang.org/x/net v0.55.0 // indirect
	golang.org/x/oauth2 v0.36.0 // indirect
	golang.org/x/sys v0.45.0 // indirect
	golang.org/x/text v0.37.0 // indirect
	google.golang.org/protobuf v1.36.11 // indirect
	gopkg.in/yaml.v3 v3.0.1 // indirect
	power-claw-bot/mcps v0.0.0 // indirect
	power-claw-bot/node-manager v0.0.0 // indirect
	power-claw-bot/python-manager v0.0.0 // indirect
)

replace (
	power-claw-bot/ai => ../ai
	power-claw-bot/common => ../common
	power-claw-bot/embed => ../embed
	power-claw-bot/env => ../env
	power-claw-bot/execute => ../execute
	power-claw-bot/hookers => ../hookers
	power-claw-bot/impls => ../impls
	power-claw-bot/import_and_export => ../import_and_export
	power-claw-bot/jsonrpc_transport => ../jsonrpc_transport
	power-claw-bot/logger => ../logger
	power-claw-bot/mcps => ../mcps
	power-claw-bot/memory => ../memory
	power-claw-bot/node-manager => ../node-manager
	power-claw-bot/postgresql => ../postgresql
	power-claw-bot/prompt => ../prompt
	power-claw-bot/python-manager => ../python-manager
	power-claw-bot/rag => ../rag
	power-claw-bot/repositories => ../repositories
	power-claw-bot/sqlite => ../sqlite
	power-claw-bot/tasks => ../tasks
)
