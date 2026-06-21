module power-claw-bot/import_and_export

go 1.25.0

require (
	github.com/firasdarwish/ore v0.7.0
	power-claw-bot/common v0.0.0
)

replace (
	power-claw-bot/common => ../common
)
