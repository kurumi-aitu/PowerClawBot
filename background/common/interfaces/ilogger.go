package interfaces

// LogLevel represents the severity of a log message.
type LogLevel int

const (
	DebugLevel LogLevel = iota
	InfoLevel
	WarnLevel
	ErrorLevel
)

// ILogger defines the contract for logging services.
type ILogger interface {
	GetLogLevel() LogLevel
	SetLogLevel(level LogLevel)
	Debug(format string, values ...any)
	Info(format string, values ...any)
	Warn(format string, values ...any)
	Error(format string, values ...any)
	RegisterCallback(callback func(message string))
	UnregisterCallback(callback func(message string))
}
