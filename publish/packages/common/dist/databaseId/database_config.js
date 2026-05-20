/**
 * 数据库配置
 * @template T - 数据库表结构 接口
 */
export class Entity {
    /**
     * 数据库表名
     */
    name;
    /**
     * 数据库表字段数组
     */
    columns;
    /**
     * 数据库表注释
     */
    comment;
    /**
     * 数据库配置构造函数
     * @param name 数据库表名
     * @param columns 数据库字段数组
     * @param comment 数据库表注释
     */
    constructor(name, columns, comment) {
        this.name = name;
        this.columns = columns;
        this.comment = comment;
    }
    /**
     * 生成创建表的 SQL 语句
     */
    toCreateTableSQL() {
        const columnDefs = this.columns.map(field => {
            let def = `${field.name} ${field.type}`;
            if (field.isPrimaryKey) {
                def += ' PRIMARY KEY';
                // 如果是 INTEGER 类型的主键，添加 AUTOINCREMENT
                if (field.type.toUpperCase() === 'INTEGER') {
                    def += ' AUTOINCREMENT';
                }
            }
            if (field.nullable === false) {
                def += ' NOT NULL';
            }
            if (field.defaultValue !== undefined) {
                if (typeof field.defaultValue === 'string' &&
                    (field.defaultValue === 'CURRENT_TIMESTAMP' || field.defaultValue.includes('('))) {
                    def += ` DEFAULT ${field.defaultValue}`;
                }
                else if (typeof field.defaultValue === 'string') {
                    def += ` DEFAULT '${field.defaultValue}'`;
                }
                else {
                    def += ` DEFAULT ${field.defaultValue}`;
                }
            }
            return def;
        }).join(',\n    ');
        return `CREATE TABLE IF NOT EXISTS ${this.name} (\n    ${columnDefs}\n)`;
    }
}
