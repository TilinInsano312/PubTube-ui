import type { ActivityEnvelope } from '../model/activity'

export function readActivityEnvelope(value: unknown): ActivityEnvelope | null {
  if (!value || typeof value !== 'object') return null
  const item = value as ActivityEnvelope
  if (![item.id, item.type, item.timestamp, item.correlationId, item.source]
    .every(value => typeof value === 'string' && value.trim()) ||
    !Number.isFinite(Date.parse(item.timestamp)) ||
    !Number.isInteger(item.version) || item.version < 1 ||
    (item.causationId != null && typeof item.causationId !== 'string') ||
    (item.payload != null && (typeof item.payload !== 'object' || Array.isArray(item.payload)))) return null
  return { ...item, causationId: item.causationId ?? null }
}
