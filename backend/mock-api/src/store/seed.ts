import type { Task } from '@fieldops/shared-types';
import type { Database, StoredUser } from './jsonStore';

const DAY_MS = 86_400_000;

// Mock credentials only. A real system stores a slow hash (bcrypt/argon2), never plaintext.
const SEED_USERS: StoredUser[] = [
  { id: 'u-mgr-1', name: 'Alex Morgan', email: 'alex@fieldops.dev', role: 'manager', password: 'password123' },
  { id: 'u-tech-1', name: 'Sam Patel', email: 'sam@fieldops.dev', role: 'technician', password: 'password123' },
  { id: 'u-tech-2', name: 'Jordan Lee', email: 'jordan@fieldops.dev', role: 'technician', password: 'password123' },
];

type SeedTask = Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'assigneeId'> & {
  lat: number;
  lng: number;
  address: string;
  dueInDays: number;
};

// Telecom and utility network jobs around Cambridge, UK.
const SEED_TASKS: SeedTask[] = [
  { title: 'Fibre splice repair – cabinet 14', description: 'Customer reports intermittent loss. Re-splice tray 3.', status: 'pending', priority: 'high', assigneeId: 'u-tech-1', lat: 52.2081, lng: 0.118, address: 'Castle St, Cambridge', dueInDays: 1 },
  { title: 'Pole inspection – route 7', description: 'Annual safety inspection of 12 poles.', status: 'in_progress', priority: 'medium', assigneeId: 'u-tech-1', lat: 52.229, lng: 0.14, address: 'Histon Rd, Cambridge', dueInDays: 2 },
  { title: 'Replace damaged duct cover', description: 'Cracked cover reported by council.', status: 'completed', priority: 'low', assigneeId: 'u-tech-2', lat: 52.199, lng: 0.137, address: 'Mill Rd, Cambridge', dueInDays: -2 },
  { title: 'Customer outage – no signal', description: 'Business customer offline since 07:00.', status: 'pending', priority: 'critical', assigneeId: 'u-tech-2', lat: 52.201, lng: 0.11, address: 'Trumpington St, Cambridge', dueInDays: 0.25 },
  { title: 'Survey new-build connection', description: 'Plan drop route for 24 new homes.', status: 'pending', priority: 'medium', assigneeId: null, lat: 52.188, lng: 0.145, address: 'Cherry Hinton Rd, Cambridge', dueInDays: 5 },
  { title: 'Street cabinet battery check', description: 'Battery backup alarm raised by NOC.', status: 'in_progress', priority: 'high', assigneeId: 'u-tech-2', lat: 52.215, lng: 0.105, address: 'Madingley Rd, Cambridge', dueInDays: -1 },
  { title: 'Manhole safety inspection', description: 'Gas test and ladder check before works.', status: 'completed', priority: 'medium', assigneeId: 'u-tech-1', lat: 52.204, lng: 0.13, address: "Parker's Piece, Cambridge", dueInDays: -3 },
  { title: 'Splitter upgrade', description: 'Superseded by network redesign.', status: 'cancelled', priority: 'low', assigneeId: 'u-tech-1', lat: 52.22, lng: 0.16, address: 'Newmarket Rd, Cambridge', dueInDays: 3 },
];

export function createSeed(): Database {
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const created = iso(now - 7 * DAY_MS);

  return {
    users: SEED_USERS.map((user) => ({ ...user })),
    tasks: SEED_TASKS.map((seed, index) => ({
      id: `task-${String(index + 1).padStart(3, '0')}`,
      title: seed.title,
      description: seed.description,
      status: seed.status,
      priority: seed.priority,
      assigneeId: seed.assigneeId,
      location: { latitude: seed.lat, longitude: seed.lng, address: seed.address },
      dueDate: iso(now + seed.dueInDays * DAY_MS),
      createdBy: 'u-mgr-1',
      createdAt: created,
      updatedAt: created,
      version: 1,
      attachments: [],
    })),
  };
}