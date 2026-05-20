package utils

import "time"

// Sleep 休眠指定毫秒数
func Sleep(ms int) {
	time.Sleep(time.Duration(ms) * time.Millisecond)
}
