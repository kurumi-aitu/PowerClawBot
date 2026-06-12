package proto

import (
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

// LogLevel 日志级别
type LogLevel int

const (
	DebugLevel LogLevel = iota
	InfoLevel
	WarnLevel
	ErrorLevel
)

// Logger 文件日志实现
// 支持异步写入、按日期分割、文件大小限制
type Logger struct {
	level      LogLevel
	logDir     string
	maxSize    int64 // 最大文件大小（字节）

	currentFile     *os.File
	currentDate     string
	currentSize     int64
	mu              sync.Mutex
}

// NewLogger 创建日志实例
// logDir: 日志文件目录
func NewLogger(logDir string) *Logger {
	return &Logger{
		level:   InfoLevel,
		logDir:  logDir,
		maxSize: 5 * 1024 * 1024, // 5MB
	}
}

// SetLevel 设置日志级别
func (l *Logger) SetLevel(level LogLevel) {
	l.level = level
}

// Debug 调试日志
func (l *Logger) Debug(format string, args ...interface{}) {
	if l.level <= DebugLevel {
		l.write("DEBUG", fmt.Sprintf(format, args...))
	}
}

// Info 信息日志
func (l *Logger) Info(format string, args ...interface{}) {
	if l.level <= InfoLevel {
		l.write("INFO", fmt.Sprintf(format, args...))
	}
}

// Warn 警告日志
func (l *Logger) Warn(format string, args ...interface{}) {
	if l.level <= WarnLevel {
		l.write("WARN", fmt.Sprintf(format, args...))
	}
}

// Error 错误日志
func (l *Logger) Error(format string, args ...interface{}) {
	if l.level <= ErrorLevel {
		l.write("ERROR", fmt.Sprintf(format, args...))
	}
}

// Close 关闭日志文件
func (l *Logger) Close() {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.currentFile != nil {
		l.currentFile.Close()
		l.currentFile = nil
	}
}

// write 写入日志
func (l *Logger) write(level, message string) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := time.Now()
	dateStr := now.Format("2006-01-02")
	timestamp := now.Format("2006-01-02 15:04:05")

	// 检查是否需要切换日期
	if l.currentDate != dateStr {
		l.rotateFile(dateStr)
	}

	// 检查文件大小
	if l.currentFile != nil && l.currentSize >= l.maxSize {
		l.rotateFile(dateStr)
	}

	// 确保目录存在
	if l.currentFile == nil {
		if err := os.MkdirAll(l.logDir, 0755); err != nil {
			fmt.Fprintf(os.Stderr, "[Logger] 创建日志目录失败: %v\n", err)
			return
		}
		l.openNewFile(dateStr)
	}

	if l.currentFile == nil {
		return
	}

	// 写入日志
	logLine := fmt.Sprintf("[ %s : %s ] : %s\n", timestamp, level, message)
	n, err := l.currentFile.WriteString(logLine)
	if err != nil {
		fmt.Fprintf(os.Stderr, "[Logger] 写入日志失败: %v\n", err)
		return
	}

	l.currentSize += int64(n)

	// 同时输出到控制台
	if level == "ERROR" {
		fmt.Fprint(os.Stderr, logLine)
	} else {
		fmt.Print(logLine)
	}
}

// rotateFile 轮转日志文件
func (l *Logger) rotateFile(dateStr string) {
	if l.currentFile != nil {
		l.currentFile.Close()
		l.currentFile = nil
	}
	l.currentDate = dateStr
	l.openNewFile(dateStr)
}

// openNewFile 打开新的日志文件
func (l *Logger) openNewFile(dateStr string) {
	// 查找可用的文件名
	fileIndex := 0
	for {
		logFilePath := filepath.Join(l.logDir, fmt.Sprintf("%s-%d.log", dateStr, fileIndex))
		
		// 检查文件是否存在且大小是否超限
		if info, err := os.Stat(logFilePath); os.IsNotExist(err) {
			// 文件不存在，创建新文件
			f, err := os.OpenFile(logFilePath, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
			if err != nil {
				fmt.Fprintf(os.Stderr, "[Logger] 打开日志文件失败: %v\n", err)
				return
			}
			l.currentFile = f
			l.currentSize = 0
			return
		} else if err == nil && info.Size() < l.maxSize {
			// 文件存在但大小未超限，追加写入
			f, err := os.OpenFile(logFilePath, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
			if err != nil {
				fmt.Fprintf(os.Stderr, "[Logger] 打开日志文件失败: %v\n", err)
				return
			}
			l.currentFile = f
			l.currentSize = info.Size()
			return
		}

		// 文件已超限，尝试下一个文件
		fileIndex++
	}
}
