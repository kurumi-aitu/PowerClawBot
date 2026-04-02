import { Repository } from './repository';
import { databaseManager } from './database';
import { userTable } from '@xyxandwxx/common/src/databaseId';
import { User } from '@xyxandwxx/common';

export class UserRepository extends Repository<User> {
  constructor() {
    super(userTable);
  }

  async createUser(userData: Omit<User, 'id' | 'created_at' | 'updated_at'>): Promise<User> {
    return await this.create({
      ...userData,
      role: userData.role || 'user'
    });
  }

  async updateUser(userId: number, userData: Partial<User>): Promise<User | null> {
    return await this.update(userId, userData);
  }

  async deleteUser(userId: number): Promise<boolean> {
    return await this.delete(userId);
  }

  async findUser(conditions: Partial<User>): Promise<User[]> {
    return await this.find(conditions);
  }

  async findAllUsers(): Promise<User[]> {
    return await this.findAll();
  }

  async findByUsername(username: string): Promise<User | null> {
    const db = databaseManager.database;
    const result = await db.get<User>('SELECT * FROM users WHERE username = ?', [username]);
    return result || null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const db = databaseManager.database;
    const result = await db.get<User>('SELECT * FROM users WHERE email = ?', [email]);
    return result || null;
  }
}

export const userRepository = new UserRepository();
