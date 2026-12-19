// ---------- Enumerations: runtime arrays + derived union types ----------
// One source for both the dropdown options in the UI and the compile-time type.
export const TASK_STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const USER_ROLES = ['technician', 'manager'] as const;
export type UserRole = (typeof USER_ROLES)[number];

// ---------- Domain entities ----------
export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface TaskLocation extends GeoPoint {
  address: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

/** The minimum needed to make an authorisation decision. */
export type Actor = Pick<User, 'id' | 'role'>;

export interface TaskAttachment {
  id: string;
  taskId: string;
  url: string; // server-relative, e.g. /uploads/<file>.jpg
  mimeType: string;
  capturedAt: string; // ISO-8601
  capturedBy: string; // user id
  location: GeoPoint | null;
  /** Radius of uncertainty of `location`, in metres. */
  accuracy?: number | null;
  /** When the GPS fix was taken. Can be earlier than capturedAt if only an older fix was available. */
  locationAt?: string | null;
  note: string | null;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  location: TaskLocation;
  dueDate: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Incremented on every write; used for optimistic concurrency. */
  version: number;
  attachments: TaskAttachment[];
}

// ---------- API contracts ----------
export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: User;
}

export interface TaskQuery {
  search?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: string;
  /** Delta sync: only tasks changed after this ISO timestamp. */
  updatedSince?: string;
}

export interface ListResponse<T> {
  items: T[];
  /** Send back as `updatedSince` on the next sync. */
  serverTime: string;
}

export interface CreateTaskRequest {
  title: string;
  description: string;
  priority: TaskPriority;
  location: TaskLocation;
  dueDate: string;
  assigneeId?: string | null;
}

export interface UpdateTaskStatusRequest {
  status: TaskStatus;
  version: number;
}

export interface AssignTaskRequest {
  assigneeId: string | null;
  version: number;
}

export interface UploadAttachmentRequest {
  /** Created by the client (UUID). Sending the same id again does not add a second photo, so retries are safe. */
  id?: string;
  mimeType: 'image/jpeg' | 'image/png';
  dataBase64: string;
  capturedAt: string;
  location?: GeoPoint | null;
  accuracy?: number | null;
  locationAt?: string | null;
  note?: string | null;
}

export interface DashboardStats {
  total: number;
  byStatus: Record<TaskStatus, number>;
  byPriority: Record<TaskPriority, number>;
  overdue: number;
  /** completed / (total - cancelled), 0..1 */
  completionRate: number;
}

// ---------- Errors ----------
export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
  };
}

/** `details` of a 409 response: the server copy, so the client can resolve the conflict. */
export interface ConflictDetails {
  serverTask: Task;
}