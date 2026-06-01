//go:build windows

package env

import "syscall"

// newSysProcAttr 创建 Windows 系统进程属性
func newSysProcAttr() *syscall.SysProcAttr {
	return &syscall.SysProcAttr{
		HideWindow: true,
	}
}
