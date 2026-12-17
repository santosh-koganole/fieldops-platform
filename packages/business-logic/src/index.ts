import type { TaskStatus } from '@fieldops/shared-types';

export function isTerminalStatus(status: TaskStatus): boolean {
  return status === 'completed';
}