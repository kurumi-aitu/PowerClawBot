/**
 * 类型工具函数
 */

/**
 * 获取对象属性的键名
 * @param obj 对象
 * @returns 属性键名
 */
export function getKey<T, K extends keyof T>(obj: T, key: K): string {
    return key as string;
}

/**
 * 通过类型访问获取字段名称
 * @param accessor 类型访问器函数
 * @returns 字段名称
 */
export function getFieldName<T extends object>(accessor: (obj: T) => any): string {
    // 创建一个代理对象，当访问属性时返回属性名
    const proxy = new Proxy({} as T, {
        get: (_, key: string) => key
    });
    return accessor(proxy as T);
}

/**
 * 示例用法：
 * 
 * interface User {
 *   id: number;
 *   name: string;
 * }
 * 
 * // 获取字段名称
 * const idField = getFieldName<User>(u => u.id); // 返回 "id"
 * const nameField = getFieldName<User>(u => u.name); // 返回 "name"
 */