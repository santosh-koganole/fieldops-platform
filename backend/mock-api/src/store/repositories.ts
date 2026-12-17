import type { Task, User } from '@fieldops/shared-types';
import { AppError } from '../errors';
import type { JsonStore, StoredUser } from './jsonStore';

// Ports: the services depend only on these interfaces.
// A MySqlTaskRepository would implement the same interface.
export interface TaskRepository {
  findAll(): Promise<Task[]>;
  findById(id: string): Promise<Task | undefined>;
  insert(task: Task): Promise<Task>;
  update(task: Task): Promise<Task>;
}

export interface UserRepository {
  findAll(): Promise<StoredUser[]>;
  findById(id: string): Promise<StoredUser | undefined>;
  findByEmail(email: string): Promise<StoredUser | undefined>;
}

export function toPublicUser({ password: _password, ...user }: StoredUser): User {
  return user;
}

// structuredClone: callers get copies, so mutating a result can't change the store
// without going through update().
export class JsonTaskRepository implements TaskRepository {
  constructor(private readonly store: JsonStore) {}

  async findAll(): Promise<Task[]> {
    return structuredClone(this.store.db.tasks);
  }

  async findById(id: string): Promise<Task | undefined> {
    const task = this.store.db.tasks.find((t) => t.id === id);
    return task && structuredClone(task);
  }

  async insert(task: Task): Promise<Task> {
    this.store.db.tasks.push(structuredClone(task));
    this.store.persist();
    return task;
  }

  async update(task: Task): Promise<Task> {
    const index = this.store.db.tasks.findIndex((t) => t.id === task.id);
    if (index === -1) throw new AppError('NOT_FOUND', `Task ${task.id} not found`);
    this.store.db.tasks[index] = structuredClone(task);
    this.store.persist();
    return task;
  }
}

export class JsonUserRepository implements UserRepository {
  constructor(private readonly store: JsonStore) {}

  async findAll(): Promise<StoredUser[]> {
    return structuredClone(this.store.db.users);
  }

  async findById(id: string): Promise<StoredUser | undefined> {
    const user = this.store.db.users.find((u) => u.id === id);
    return user && structuredClone(user);
  }

  async findByEmail(email: string): Promise<StoredUser | undefined> {
    const user = this.store.db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    return user && structuredClone(user);
  }
}