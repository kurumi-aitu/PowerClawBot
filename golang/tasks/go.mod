module power-claw-bot/tasks

go 1.22

require (
	github.com/firasdarwish/ore v0.7.0
	github.com/google/uuid v1.6.0
	github.com/robfig/cron/v3 v3.0.1
	power-claw-bot/common v0.0.0
)

require github.com/stretchr/testify v1.11.1 // indirect

replace power-claw-bot/common => ../common
