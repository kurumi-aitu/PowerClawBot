/**
 * 类型工具函数测试
 */
import { getFieldName, getKey } from './typeHelpers.js';
import { User } from '../datastructs/tables/user.js';

// 测试getKey函数
describe('getKey', () => {
    it('should return the key name as string', () => {
        const user = { id: 1, name: 'test' };
        expect(getKey(user, 'id')).toBe('id');
        expect(getKey(user, 'name')).toBe('name');
    });
});

// 测试getFieldName函数
describe('getFieldName', () => {
    it('should return the field name for User.id', () => {
        const idField = getFieldName<User>(u => u.id);
        expect(idField).toBe('id');
    });

    it('should return the field name for User.username', () => {
        const usernameField = getFieldName<User>(u => u.username);
        expect(usernameField).toBe('username');
    });

    it('should return the field name for User.email', () => {
        const emailField = getFieldName<User>(u => u.email);
        expect(emailField).toBe('email');
    });

    it('should return the field name for User.password', () => {
        const passwordField = getFieldName<User>(u => u.password);
        expect(passwordField).toBe('password');
    });

    it('should return the field name for User.role', () => {
        const roleField = getFieldName<User>(u => u.role);
        expect(roleField).toBe('role');
    });

    it('should return the field name for User.created_at', () => {
        const createdAtField = getFieldName<User>(u => u.created_at);
        expect(createdAtField).toBe('created_at');
    });

    it('should return the field name for User.updated_at', () => {
        const updatedAtField = getFieldName<User>(u => u.updated_at);
        expect(updatedAtField).toBe('updated_at');
    });
});
