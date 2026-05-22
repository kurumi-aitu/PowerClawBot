package config

// RuntimeInfo describes the host environment.
type RuntimeInfo struct {
	// Host is the machine hostname.
	Host string `json:"host"`

	// Platform is the operating system platform.
	Platform string `json:"platform"`

	// Arch is the CPU architecture.
	Arch string `json:"arch"`
}
