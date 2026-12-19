import type { GeoPoint, TaskLocation } from '@fieldops/shared-types';
import { AppError } from './errors';

const invalid = (message: string) => new AppError('VALIDATION_ERROR', message);

export function requireString(value: unknown, field: string, maxLength = 500): string {
  if (typeof value !== 'string' || value.trim() === '') throw invalid(`${field} is required`);
  if (value.length > maxLength) throw invalid(`${field} must be at most ${maxLength} characters`);
  return value.trim();
}

export function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

export function requireOneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw invalid(`${field} must be one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

export function optionalOneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T | undefined {
  return value === undefined || value === '' ? undefined : requireOneOf(value, allowed, field);
}

export function requireIsoDate(value: unknown, field: string): string {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) throw invalid(`${field} must be an ISO-8601 date`);
  return new Date(value).toISOString();
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function optionalUuid(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !UUID.test(value)) throw invalid(`${field} must be a UUID`);
  return value.toLowerCase();
}

export function optionalNonNegative(value: unknown, field: string): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw invalid(`${field} must be zero or more`);
  return value;
}

export function requireVersion(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw invalid('version must be a positive integer');
  }
  return value;
}

export function requireGeoPoint(value: unknown, field: string): GeoPoint {
  if (typeof value !== 'object' || value === null) throw invalid(`${field} is required`);
  const { latitude, longitude } = value as Record<string, unknown>;
  if (typeof latitude !== 'number' || latitude < -90 || latitude > 90) throw invalid(`${field}.latitude is invalid`);
  if (typeof longitude !== 'number' || longitude < -180 || longitude > 180) throw invalid(`${field}.longitude is invalid`);
  return { latitude, longitude };
}

export function optionalGeoPoint(value: unknown, field: string): GeoPoint | null {
  return value === undefined || value === null ? null : requireGeoPoint(value, field);
}

export function requireLocation(value: unknown): TaskLocation {
  const point = requireGeoPoint(value, 'location');
  const address = requireString((value as Record<string, unknown>).address, 'location.address');
  return { ...point, address };
}