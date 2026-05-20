package utils

import (
	"golang.org/x/crypto/bcrypt"
)

// bcrypt 计算成本因子
const saltRounds = 10

// HashPassword 对密码进行 bcrypt 哈希加密
func HashPassword(password string) (string, error) {
	bytes, err := bcrypt.GenerateFromPassword([]byte(password), saltRounds)
	return string(bytes), err
}

// VerifyPassword 验证密码是否匹配
func VerifyPassword(password, hash string) bool {
	err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
	return err == nil
}
