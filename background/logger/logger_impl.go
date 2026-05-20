package logger

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"power-claw-bot/common/interfaces"
	"reflect"
	"strings"
	"sync"
	"time"
)

// logTask represents a single log entry waiting to be written.
type logTask struct {
	content string
	level   interfaces.LogLevel
}

// CliLogger implements interfaces.ILogger with file output, queueing, rotation and callbacks.
type CliLogger struct {
	logLevel interfaces.LogLevel
	rootDir  string

	maxLogSize int64

	currentLogFilePath string
	currentLogDate     string

	writeQueue   []logTask
	isProcessing bool
	queueMu      sync.Mutex

	callbacks map[uintptr]func(message string)
	cbMu      sync.RWMutex

	writeMu sync.Mutex
}

// NewLogger creates a CliLogger that writes to <rootDir>/logs.
func NewLogger(rootDir string) *CliLogger {
	return &CliLogger{
		logLevel:   interfaces.InfoLevel,
		rootDir:    rootDir,
		maxLogSize: 5 * 1024 * 1024, // 5 MB
		callbacks:  make(map[uintptr]func(message string)),
	}
}

// GetLogLevel returns the current log level.
func (l *CliLogger) GetLogLevel() interfaces.LogLevel {
	return interfaces.LogLevel(l.logLevel)
}

// SetLogLevel sets the current log level.
func (l *CliLogger) SetLogLevel(level interfaces.LogLevel) {
	l.logLevel = level
}

// Debug logs a debug message.
func (l *CliLogger) Debug(format string, values ...any) {
	l.log(interfaces.DebugLevel, "DEBUG", fmt.Sprintf(format, values...))
}

// Info logs an info message.
func (l *CliLogger) Info(format string, values ...any) {
	l.log(interfaces.InfoLevel, "INFO", fmt.Sprintf(format, values...))
}

// Warn logs a warning message.
func (l *CliLogger) Warn(format string, values ...any) {
	l.log(interfaces.WarnLevel, "WARN", fmt.Sprintf(format, values...))
}

// Error logs an error message.
func (l *CliLogger) Error(format string, values ...any) {
	l.log(interfaces.ErrorLevel, "ERROR", fmt.Sprintf(format, values...))
}

// RegisterCallback adds a callback that receives every formatted log line.
func (l *CliLogger) RegisterCallback(callback func(message string)) {
	ptr := reflect.ValueOf(callback).Pointer()
	l.cbMu.Lock()
	defer l.cbMu.Unlock()
	l.callbacks[ptr] = callback
}

// UnregisterCallback removes a previously registered callback.
func (l *CliLogger) UnregisterCallback(callback func(message string)) {
	ptr := reflect.ValueOf(callback).Pointer()
	l.cbMu.Lock()
	defer l.cbMu.Unlock()
	delete(l.callbacks, ptr)
}

// ---------------------------------------------------------------------------
// Internal implementation
// ---------------------------------------------------------------------------

func (l *CliLogger) log(level interfaces.LogLevel, levelName string, messages ...any) {
	if level < l.logLevel {
		return
	}

	timestamp := l.formatDate()
	formattedMessage := l.formatMessage(messages)
	output := fmt.Sprintf("[ %s : %s ] : %s\n", timestamp, levelName, formattedMessage)

	// Enqueue for async file writing.
	l.queueMu.Lock()
	l.writeQueue = append(l.writeQueue, logTask{content: output, level: level})
	shouldProcess := !l.isProcessing
	l.isProcessing = true
	l.queueMu.Unlock()

	if shouldProcess {
		go l.processQueue()
	}

	// Invoke callbacks.
	l.cbMu.RLock()
	cbs := make([]func(string), 0, len(l.callbacks))
	for _, cb := range l.callbacks {
		cbs = append(cbs, cb)
	}
	l.cbMu.RUnlock()

	for _, cb := range cbs {
		cb(output)
	}
}

func (l *CliLogger) processQueue() {
	for {
		l.queueMu.Lock()
		if len(l.writeQueue) == 0 {
			l.isProcessing = false
			l.queueMu.Unlock()
			return
		}
		task := l.writeQueue[0]
		l.writeQueue = l.writeQueue[1:]
		l.queueMu.Unlock()

		l.writeToFile(task.content, task.level)
	}
}

func (l *CliLogger) writeToFile(content string, level interfaces.LogLevel) {
	l.writeMu.Lock()
	defer l.writeMu.Unlock()

	logFilePath := l.getLoggerPath()

	dir := filepath.Dir(logFilePath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		l.fallbackOutput(content, level)
		return
	}

	f, err := os.OpenFile(logFilePath, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
	if err != nil {
		l.fallbackOutput(content, level)
		return
	}
	defer f.Close()

	if _, err := f.WriteString(content); err != nil {
		l.fallbackOutput(content, level)
	}
}

func (l *CliLogger) getLoggerPath() string {
	dateStr := l.getDateString()
	logsDir := filepath.Join(l.rootDir, "logs")

	if l.currentLogDate != dateStr {
		l.currentLogFilePath = ""
		l.currentLogDate = dateStr
	}

	if l.currentLogFilePath != "" {
		if info, err := os.Stat(l.currentLogFilePath); err == nil && info.Size() < l.maxLogSize {
			return l.currentLogFilePath
		}
	}

	fileIndex := 0
	for {
		logFilePath := filepath.Join(logsDir, fmt.Sprintf("%s-%d.log", dateStr, fileIndex))
		if _, err := os.Stat(logFilePath); os.IsNotExist(err) {
			l.currentLogFilePath = logFilePath
			return logFilePath
		}

		if info, err := os.Stat(logFilePath); err == nil && info.Size() < l.maxLogSize-100*1024 {
			l.currentLogFilePath = logFilePath
			return logFilePath
		}

		fileIndex++
	}
}

func (l *CliLogger) getDateString() string {
	return time.Now().Format("2006-01-02")
}

func (l *CliLogger) formatDate() string {
	return time.Now().Format("2006-01-02 15:04:05")
}

func (l *CliLogger) formatMessage(messages []any) string {
	parts := make([]string, len(messages))
	for i, msg := range messages {
		switch v := msg.(type) {
		case error:
			parts[i] = v.Error()
		case string:
			parts[i] = v
		default:
			rv := reflect.ValueOf(msg)
			if rv.Kind() == reflect.Ptr && rv.IsNil() {
				parts[i] = "null"
				continue
			}
			if rv.Kind() == reflect.Struct || rv.Kind() == reflect.Map || rv.Kind() == reflect.Slice || rv.Kind() == reflect.Array {
				b, err := json.MarshalIndent(msg, "", "  ")
				if err != nil {
					parts[i] = fmt.Sprint(msg)
				} else {
					parts[i] = string(b)
				}
			} else {
				parts[i] = fmt.Sprint(msg)
			}
		}
	}
	return strings.Join(parts, " ")
}

func (l *CliLogger) fallbackOutput(content string, level interfaces.LogLevel) {
	lines := strings.Split(content, "\n")
	for _, line := range lines {
		if strings.TrimSpace(line) == "" {
			continue
		}
		if level >= interfaces.ErrorLevel {
			fmt.Fprintln(os.Stderr, line)
		} else {
			fmt.Fprintln(os.Stdout, line)
		}
	}
}
