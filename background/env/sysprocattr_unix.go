//go:build !windows

package env

import "syscall"

// newSysProcAttr 创建 Unix 系统进程属性，用于创建新进程组
func newSysProcAttr() *syscall.SysProcAttr {
	return &syscall.SysProcAttr{
		Setpgid: true,
	}
}
