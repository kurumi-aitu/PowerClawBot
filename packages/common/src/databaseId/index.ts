import { User } from '../datastructs/tables/User';
import { DatabaseConfig, DatabaseField } from './database_config';

export { DatabaseConfig, DatabaseField };

export const userTable = new DatabaseConfig<User>('users', [
    { name: 'id', type: 'INTEGER', isPrimaryKey: true },
    { name: 'username', type: 'TEXT', nullable: false },
    { name: 'password', type: 'TEXT', nullable: false },
    { name: 'role', type: 'TEXT', nullable: false, defaultValue: 'user' },
    { name: 'status', type: 'TEXT', nullable: false, defaultValue: 'active' },
    { name: 'created_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
    { name: 'updated_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
], '用户表');




