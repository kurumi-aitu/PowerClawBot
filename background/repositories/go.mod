module power-claw-bot/repositories

go 1.25.0

require (
	github.com/Masterminds/squirrel v1.5.4
	github.com/google/uuid v1.6.0
	github.com/jmoiron/sqlx v1.4.0
	power-claw-bot/common v0.0.0
)

require (
	github.com/lann/builder v0.0.0-20180802200727-47ae307949d0 // indirect
	github.com/lann/ps v0.0.0-20150810152359-62de8c46ede0 // indirect
	gopkg.in/yaml.v3 v3.0.1 // indirect
)

replace power-claw-bot/common => ../common
