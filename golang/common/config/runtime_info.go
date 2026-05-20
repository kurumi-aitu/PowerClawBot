package config

// RuntimeInfo describes the host environment.
type RuntimeInfo struct {
	// Host is the machine hostname.
	Host string

	// Platform is the operating system platform.
	Platform string

	// Arch is the CPU architecture.
	Arch string
}
