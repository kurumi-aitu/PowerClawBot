import { Entity } from '../databaseId/database_config.js';
export { Entity };
export const userTable = new Entity('users', [
    { name: 'id', type: 'INTEGER', isPrimaryKey: true },
    { name: 'username', type: 'TEXT', nullable: false },
    { name: 'email', type: 'TEXT', nullable: false },
    { name: 'password', type: 'TEXT', nullable: false },
    { name: 'role', type: 'TEXT', nullable: false, defaultValue: 'user' },
    { name: 'created_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
    { name: 'updated_at', type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
], '用户表');
