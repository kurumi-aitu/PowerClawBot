
/**
 * 数据库字段
 */
export interface DatabaseField {
    /**
     * 数据库字段名
     */
    name: string;
    /**
     * 数据库字段注释
     */
    comment?: string;

    /**
     * 数据库字段类型
     */
    type: string;

    /**
     * 数据库字段是否可为 null
     */
    nullable?: boolean;

    /**
     * 数据库字段是否为主键
     */
    isPrimaryKey?: boolean;
    /**
     * 数据库字段默认值
     */
    defaultValue?: any;
}


/**
 * 数据库配置
 * @template T - 数据库表结构 接口
 */
export class Entity<T> {
    /**
     * 数据库表名
     */
    public name: string;

    /**
     * 数据库表字段数组
     */
    public columns: DatabaseField[];

    /**
     * 数据库表注释
     */
    public comment?: string;

    /**
     * 数据库配置构造函数
     * @param name 数据库表名
     * @param columns 数据库字段数组
     * @param comment 数据库表注释
     */
    constructor(name: string, columns: DatabaseField[], comment?: string) {
        this.name = name;
        this.columns = columns;
        this.comment = comment;
    }

    /**
     * 生成创建表的 SQL 语句
     */
    public toCreateTableSQL(): string {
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
                } else if (typeof field.defaultValue === 'string') {
                    def += ` DEFAULT '${field.defaultValue}'`;
                } else {
                    def += ` DEFAULT ${field.defaultValue}`;
                }
            }

            return def;
        }).join(',\n    ');

        return `CREATE TABLE IF NOT EXISTS ${this.name} (\n    ${columnDefs}\n)`;
    }

}

