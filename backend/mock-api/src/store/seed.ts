import type { Task } from '@fieldops/shared-types';
import type { Database, StoredUser } from './jsonStore';

const DAY_MS = 86_400_000;

// Mock credentials only. A real system stores a slow hash (bcrypt/argon2), never plaintext.
const SEED_USERS: StoredUser[] = [
  { id: 'u-mgr-1', name: 'Santosh Koganole', email: 'santosh@fieldops.dev', role: 'manager', password: 'password123' },
  { id: 'u-tech-1', name: 'Ravi Kumar', email: 'ravi@fieldops.dev', role: 'technician', password: 'password123' },
  { id: 'u-tech-2', name: 'Ashok', email: 'ashok@fieldops.dev', role: 'technician', password: 'password123' },
];

type SeedTask = Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'assigneeId'> & {
  lat: number;
  lng: number;
  address: string;
  dueInDays: number;
};

// Telecom and utility network jobs around Bengaluru, India.
const SEED_TASKS: SeedTask[] = [
  { title: 'Fibre splice repair – cabinet 14', description: 'Customer reports intermittent loss. Re-splice tray 3.', status: 'pending', priority: 'high', assigneeId: 'u-tech-1', lat: 12.9756, lng: 77.605, address: 'MG Road, Bengaluru, Karnataka 560001', dueInDays: 1 },
  { title: 'Pole inspection – route 7', description: 'Annual safety inspection of 12 poles.', status: 'in_progress', priority: 'medium', assigneeId: 'u-tech-1', lat: 12.9719, lng: 77.6412, address: '100 Feet Road, Indiranagar, Bengaluru 560038', dueInDays: 2 },
  { title: 'Replace damaged duct cover', description: 'Cracked cover reported by BBMP.', status: 'completed', priority: 'low', assigneeId: 'u-tech-2', lat: 12.9352, lng: 77.6245, address: '5th Block, Koramangala, Bengaluru 560095', dueInDays: -2 },
  { title: 'Customer outage – no signal', description: 'IT park customer offline since 07:00.', status: 'pending', priority: 'critical', assigneeId: 'u-tech-2', lat: 12.9698, lng: 77.75, address: 'Whitefield Main Road, Whitefield, Bengaluru 560066', dueInDays: 0.25 },
  { title: 'Survey new-build connection', description: 'Plan drop route for 24 new apartments.', status: 'pending', priority: 'medium', assigneeId: null, lat: 12.9116, lng: 77.6474, address: 'Sector 2, HSR Layout, Bengaluru 560102', dueInDays: 5 },
  { title: 'Street cabinet battery check', description: 'Battery backup alarm raised by NOC.', status: 'in_progress', priority: 'high', assigneeId: 'u-tech-2', lat: 12.925, lng: 77.5838, address: '4th Block, Jayanagar, Bengaluru 560011', dueInDays: -1 },
  { title: 'Manhole safety inspection', description: 'Gas test and ladder check before works.', status: 'completed', priority: 'medium', assigneeId: 'u-tech-1', lat: 13.0035, lng: 77.571, address: '8th Cross, Malleshwaram, Bengaluru 560003', dueInDays: -3 },
  { title: 'Splitter upgrade', description: 'Superseded by network redesign.', status: 'cancelled', priority: 'low', assigneeId: 'u-tech-1', lat: 12.8452, lng: 77.6602, address: 'Phase 1, Electronic City, Bengaluru 560100', dueInDays: 3 },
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