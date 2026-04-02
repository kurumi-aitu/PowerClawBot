import { databaseManager } from './database';

interface Entity {
  id?: number;
}

export class Repository<T extends Entity> {
  constructor(private tableName: string) {}

  async create(data: Omit<T, 'id'>): Promise<T> {
    const db = databaseManager.database;
    const keys = Object.keys(data);
    const values = Object.values(data);
    const placeholders = keys.map(() => '?').join(', ');

    const result = await db.run(
      `INSERT INTO ${this.tableName} (${keys.join(', ')}) VALUES (${placeholders})`,
      values
    );

    return {
      ...data,
      id: result.lastID
    } as T;
  }

  async findById(id: number): Promise<T | null> {
    const db = databaseManager.database;
    const result = await db.get<T>(`SELECT * FROM ${this.tableName} WHERE id = ?`, [id]);
    return result || null;
  }

  async findAll(): Promise<T[]> {
    const db = databaseManager.database;
    const result = await db.all(`SELECT * FROM ${this.tableName}`);
    return result as T[];
  }

  async find(conditions: Partial<T>): Promise<T[]> {
    const db = databaseManager.database;
    const whereClause = Object.entries(conditions)
      .map(([key]) => `${key} = ?`)
      .join(' AND ');
    const values = Object.values(conditions);

    const result = await db.all(
      `SELECT * FROM ${this.tableName} WHERE ${whereClause}`,
      values
    );
    return result as T[];
  }

  async update(id: number, data: Partial<T>): Promise<T | null> {
    const db = databaseManager.database;
    const setClause = Object.entries(data)
      .map(([key]) => `${key} = ?`)
      .join(', ');
    const values = [...Object.values(data), id];

    const result = await db.run(
      `UPDATE ${this.tableName} SET ${setClause} WHERE id = ?`,
      values
    );

    if (result.changes && result.changes > 0) {
      return await this.findById(id);
    }
    return null;
  }

  async delete(id: number): Promise<boolean> {
    const db = databaseManager.database;
    const result = await db.run(`DELETE FROM ${this.tableName} WHERE id = ?`, [id]);
    return Boolean(result.changes && result.changes > 0);
  }

  async findByType(type: string, conditions: Partial<T> = {}): Promise<T[]> {
    const db = databaseManager.database;
    const whereConditions = ["type = ?"];
    const values = [type];

    for (const [key, value] of Object.entries(conditions)) {
      whereConditions.push(`${key} = ?`);
      values.push(value);
    }

    const whereClause = whereConditions.join(' AND ');
    const result = await db.all(
      `SELECT * FROM ${this.tableName} WHERE ${whereClause}`,
      values
    );
    return result as T[];
  }
}
