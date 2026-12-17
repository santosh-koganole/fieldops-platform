import axios from 'axios';
import type {
  AssignTaskRequest,
  CreateTaskRequest,
  DashboardStats,
  ListResponse,
  LoginRequest,
  LoginResponse,
  Task,
  TaskQuery,
  UpdateTaskStatusRequest,
  UploadAttachmentRequest,
  User,
} from '@fieldops/shared-types';
import { toApiError } from './errors';
import type { TokenStore } from './tokenStore';

export interface FieldOpsClientOptions {
  /** Including the version prefix, e.g. http://localhost:4000/api/v1 */
  baseURL: string;
  tokenStore: TokenStore;
  timeoutMs?: number;
  /** Called when an authenticated request gets 401 (token expired or revoked). */
  onUnauthorized?: () => void;
}

const LOGIN_PATH = '/auth/login';

export function createFieldOpsClient({ baseURL, tokenStore, timeoutMs = 15_000, onUnauthorized }: FieldOpsClientOptions) {
  const http = axios.create({ baseURL, timeout: timeoutMs });

  http.interceptors.request.use(async (config) => {
    const token = await tokenStore.getToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });

  http.interceptors.response.use(undefined, (error: unknown) => {
    const apiError = toApiError(error);
    // A failed login is a wrong password, not an expired session.
    const isLogin = axios.isAxiosError(error) && error.config?.url === LOGIN_PATH;
    if (apiError.status === 401 && !isLogin) onUnauthorized?.();
    return Promise.reject(apiError);
  });

  const enc = encodeURIComponent;

  return {
    auth: {
      async login(credentials: LoginRequest): Promise<LoginResponse> {
        const { data } = await http.post<LoginResponse>(LOGIN_PATH, credentials);
        await tokenStore.setToken(data.token);
        return data;
      },
      async me(): Promise<User> {
        return (await http.get<User>('/auth/me')).data;
      },
      async logout(): Promise<void> {
        await tokenStore.setToken(null);
      },
    },
    users: {
      async list(): Promise<User[]> {
        return (await http.get<User[]>('/users')).data;
      },
    },
    dashboard: {
      async stats(): Promise<DashboardStats> {
        return (await http.get<DashboardStats>('/dashboard/stats')).data;
      },
    },
    tasks: {
      async list(query: TaskQuery = {}): Promise<ListResponse<Task>> {
        return (await http.get<ListResponse<Task>>('/tasks', { params: query })).data;
      },
      async get(id: string): Promise<Task> {
        return (await http.get<Task>(`/tasks/${enc(id)}`)).data;
      },
      async create(input: CreateTaskRequest): Promise<Task> {
        return (await http.post<Task>('/tasks', input)).data;
      },
      async updateStatus(id: string, body: UpdateTaskStatusRequest): Promise<Task> {
        return (await http.patch<Task>(`/tasks/${enc(id)}/status`, body)).data;
      },
      async assign(id: string, body: AssignTaskRequest): Promise<Task> {
        return (await http.patch<Task>(`/tasks/${enc(id)}/assign`, body)).data;
      },
      async addAttachment(id: string, body: UploadAttachmentRequest): Promise<Task> {
        // Photos are large: allow a longer timeout than normal requests.
        return (await http.post<Task>(`/tasks/${enc(id)}/attachments`, body, { timeout: 60_000 })).data;
      },
    },
  };
}

export type FieldOpsClient = ReturnType<typeof createFieldOpsClient>;