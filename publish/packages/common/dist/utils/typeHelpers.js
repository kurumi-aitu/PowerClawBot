/**
 * 类型工具函数
 */
/**
 * 获取对象属性的键名
 * @param obj 对象
 * @returns 属性键名
 */
export function getKey(obj, key) {
    return key;
}
/**
 * 通过类型访问获取字段名称
 * @param accessor 类型访问器函数
 * @returns 字段名称
 */
export function getFieldName(accessor) {
    // 创建一个代理对象，当访问属性时返回属性名
    const proxy = new Proxy({}, {
        get: (_, key) => key
    });
    return accessor(proxy);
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
