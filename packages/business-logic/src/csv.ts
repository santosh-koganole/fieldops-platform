import type { Task } from '@fieldops/shared-types';

function escapeCell(value: string): string {
  // CSV/formula injection: Excel executes cells starting with = + - @ as formulas.
  // Prefix text (not numbers such as negative longitudes) with an apostrophe.
  const safe = /^[=+\-@\t\r]/.test(value) && Number.isNaN(Number(value)) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function tasksToCsv(tasks: readonly Task[]): string {
  const header = ['id', 'title', 'status', 'priority', 'assigneeId', 'address', 'latitude', 'longitude', 'dueDate', 'updatedAt'];
  const rows = tasks.map((t) => [
    t.id,
    t.title,
    t.status,
    t.priority,
    t.assigneeId ?? '',
    t.location.address,
    String(t.location.latitude),
    String(t.location.longitude),
    t.dueDate,
    t.updatedAt,
  ]);
  return [header, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');
}
