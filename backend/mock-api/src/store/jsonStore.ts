import fs from 'node:fs';
import path from 'node:path';
import type { Task, User } from '@fieldops/shared-types';
import { createSeed } from './seed';

export interface StoredUser extends User {
  password: string;
}

export interface Database {
  users: StoredUser[];
  tasks: Task[];
}

/**
 * Loads data/db.json into memory and rewrites it after each change.
 * Writes go to a temporary file that is then renamed over db.json,
 * so a crash mid-write can't leave a half-written file.
 * Synchronous I/O blocks the event loop: acceptable for a mock, never for production.
 */
export class JsonStore {
  private readonly file: string;
  private readonly data: Database;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.file = path.join(dataDir, 'db.json');

    if (fs.existsSync(this.file)) {
      this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Database;
    } else {
      this.data = createSeed();
      this.persist();
    }
  }

  get db(): Database {
    return this.data;
  }

  persist(): void {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}