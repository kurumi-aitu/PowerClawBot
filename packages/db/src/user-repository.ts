import { Repository } from './repository';
import { User } from './models/user';
import { databaseManager } from './database';

export class UserRepository extends Repository<User> {
  constructor() {
    super('users');
  }

  async createUser(userData: Omit<User, 'id' | 'created_at' | 'updated_at'>): Promise<User> {
    return await this.create({
      ...userData,
      role: userData.role || 'user',
      status: userData.status || 'active'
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
