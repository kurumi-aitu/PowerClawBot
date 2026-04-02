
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
    public tableName: string;
    /**
     * 数据库表字段数组
     */
    public fields: DatabaseField[];

    /**
     * 数据库表注释
     */
    public comment?: string;
    /**
     * 数据库配置构造函数
     * @param tableName 数据库表名
     * @param fields  数据库字段数组
     * @param comment 数据库表注释
     */
    constructor(tableName: string, fields: DatabaseField[], comment?: string) {
        this.tableName = tableName;
        this.fields = fields;
        this.comment = comment;
    }

}

