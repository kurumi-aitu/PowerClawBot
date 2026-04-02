import * as sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';

interface TableSchema {
  [column: string]: {
    type: string;
    constraints: string[];
  };
}

interface AlterTableChanges {
  add?: TableSchema;
  drop?: string[];
  modify?: TableSchema;
}

export class DatabaseManager {
  private db: Database | null = null;

  async connect(dbPath: string = ':memory:'): Promise<void> {
    this.db = await open({
      filename: dbPath,
      driver: sqlite3.Database
    });
    await this.createTables();
  }

  async disconnect(): Promise<void> {
    if (this.db) {
      await this.db.close();
      this.db = null;
    }
  }

  private async createTables(): Promise<void> {
    if (!this.db) return;

    // 创建用户表
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        role TEXT DEFAULT 'user',
        status TEXT DEFAULT 'active'
      );
    `);
  }

  async createTable(tableName: string, schema: TableSchema): Promise<void> {
    if (!this.db) throw new Error('Database not connected');

    const columns = Object.entries(schema)
      .map(([name, { type, constraints }]) => {
        return `${name} ${type} ${constraints.join(' ')}`.trim();
      })
      .join(', ');

    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS ${tableName} (
        ${columns}
      );
    `);
  }

  async dropTable(tableName: string): Promise<void> {
    if (!this.db) throw new Error('Database not connected');
    await this.db.exec(`DROP TABLE IF EXISTS ${tableName};`);
  }

  async alterTable(tableName: string, changes: AlterTableChanges): Promise<void> {
    if (!this.db) throw new Error('Database not connected');

    if (changes.add) {
      for (const [column, { type, constraints }] of Object.entries(changes.add)) {
        await this.db.exec(`
          ALTER TABLE ${tableName} ADD COLUMN ${column} ${type} ${constraints.join(' ')};
        `);
      }
    }

    if (changes.drop) {
      // SQLite doesn't support DROP COLUMN directly
      // Need to recreate the table
      const columns = await this.getTableColumns(tableName);
      const remainingColumns = columns.filter(col => !changes.drop!.includes(col));
      
      if (remainingColumns.length > 0) {
        await this.db.exec(`
          CREATE TABLE ${tableName}_temp AS SELECT ${remainingColumns.join(', ')} FROM ${tableName};
          DROP TABLE ${tableName};
          ALTER TABLE ${tableName}_temp RENAME TO ${tableName};
        `);
      }
    }
  }

  private async getTableColumns(tableName: string): Promise<string[]> {
    if (!this.db) throw new Error('Database not connected');
    
    const rows = await this.db.all(`PRAGMA table_info(${tableName});`);
    return rows.map((row: any) => row.name);
  }

  get database(): Database {
    if (!this.db) throw new Error('Database not connected');
    return this.db;
  }
}

export const databaseManager = new DatabaseManager();
