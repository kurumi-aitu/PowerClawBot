/**
 * 安全存储服务
 * 在 Electron 环境中使用 localStorage，但提供了更好的类型安全和错误处理
 */

export class SecureStorage {
  private static instance: SecureStorage;

  private constructor() {}

  static getInstance(): SecureStorage {
    if (!SecureStorage.instance) {
      SecureStorage.instance = new SecureStorage();
    }
    return SecureStorage.instance;
  }

  /**
   * 存储数据
   * @param key 键名
   * @param value 值（会自动序列化）
   */
  set<T>(key: string, value: T): void {
    try {
      const serialized = JSON.stringify(value);
      localStorage.setItem(key, serialized);
    } catch (error) {
      console.error(`Failed to save ${key}:`, error);
    }
  }

  /**
   * 获取数据
   * @param key 键名
   * @returns 值（会自动反序列化）
   */
  get<T>(key: string): T | null {
    try {
      const item = localStorage.getItem(key);
      if (!item) return null;
      return JSON.parse(item) as T;
    } catch (error) {
      console.error(`Failed to read ${key}:`, error);
      return null;
    }
  }

  /**
   * 获取字符串数据（不进行 JSON 解析）
   * @param key 键名
   */
  getString(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      console.error(`Failed to read ${key}:`, error);
      return null;
    }
  }

  /**
   * 删除数据
   * @param key 键名
   */
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.error(`Failed to remove ${key}:`, error);
    }
  }

  /**
   * 清除所有数据
   */
  clear(): void {
    try {
      localStorage.clear();
    } catch (error) {
      console.error('Failed to clear storage:', error);
    }
  }

  /**
   * 检查键是否存在
   * @param key 键名
   */
  has(key: string): boolean {
    return localStorage.getItem(key) !== null;
  }
}

export const secureStorage = SecureStorage.getInstance();
