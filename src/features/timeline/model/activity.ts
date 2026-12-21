export const EDITORIAL_ACTIVITY_TYPES = [
  'video.uploaded',
  'metadata.updated',
  'publish.scheduled',
  'publish.completed',
  'publish.failed',
] as const

export type EditorialActivityType = (typeof EDITORIAL_ACTIVITY_TYPES)[number]
export type ActivityFilterType = EditorialActivityType | 'all'

export interface ActivityEnvelope {
  id: string
  type: string
  version: number
  timestamp: string
  correlationId: string
  causationId: string | null
  source: string
  payload?: Record<string, unknown> | null
}

export interface ActivityFilters {
  type: ActivityFilterType
  query: string
  correlationId: string
}

export interface ProjectedActivity {
  id: string
  type: string
  version: number
  timestamp: string
  correlationId: string
  causationId: string | null
  source: string
  title: string | null
  contentId: string | null
  contentReference: string | null
  label: string
  summary: string
  envelope: ActivityEnvelope
}

export interface ActivityGroup {
  correlationId: string
  latestTimestamp: string
  events: ProjectedActivity[]
}

export interface DeduplicationDiagnostic {
  id: string
  firstTimestamp: string
  duplicateTimestamp: string
  reason: string
}

export interface TimelineProjection {
  events: ProjectedActivity[]
  groups: ActivityGroup[]
  diagnostics: DeduplicationDiagnostic[]
}

export interface ActivityDetailField {
  label: string
  value: string
}

const ACTIVITY_LABELS: Record<EditorialActivityType, string> = {
  'video.uploaded': 'Video cargado',
  'metadata.updated': 'Metadatos actualizados',
  'publish.scheduled': 'Publicación programada',
  'publish.completed': 'Publicación completada',
  'publish.failed': 'Publicación fallida',
}

const FAILURE_MESSAGES: Record<string, string> = {
  QUOTA_EXCEEDED: 'Se alcanzó la cuota de la plataforma de publicación.',
}

const EMPTY_FILTERS: ActivityFilters = {
  type: 'all',
  query: '',
  correlationId: '',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readPayloadValue(payload: Record<string, unknown> | null | undefined, paths: string[]): unknown {
  for (const path of paths) {
    let value: unknown = payload

    for (const segment of path.split('.')) {
      if (!isRecord(value)) {
        value = undefined
        break
      }

      value = value[segment]
    }

    if (value !== undefined && value !== null) {
      return value
    }
  }

  return null
}

function readString(payload: Record<string, unknown> | null | undefined, paths: string[]): string | null {
  const value = readPayloadValue(payload, paths)
  if (typeof value !== 'string') {
    return null
  }

  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

function readNumber(payload: Record<string, unknown> | null | undefined, paths: string[]): number | null {
  const value = readPayloadValue(payload, paths)
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }

  return null
}

function activityContentId(event: ActivityEnvelope): string | null {
  return readString(event.payload, ['contentId', 'content_id', 'content.id', 'video.contentId'])
}

function activityReference(event: ActivityEnvelope): string | null {
  return readString(event.payload, [
    'videoReference',
    'video.reference',
    'reference',
    'filename',
    'fileName',
    'videoId',
    'youtubeVideoId',
  ])
}

function metadataTitle(event: ActivityEnvelope): string | null {
  if (event.type !== 'metadata.updated') {
    return null
  }

  return readString(event.payload, ['title', 'metadata.title', 'metadata.updated.title'])
}

function compareTimestamp(left: string, right: string): number {
  const leftTime = Date.parse(left)
  const rightTime = Date.parse(right)

  if (Number.isFinite(leftTime) && Number.isFinite(rightTime)) {
    return leftTime - rightTime
  }

  return left.localeCompare(right)
}

function compareEventsAscending(left: ProjectedActivity, right: ProjectedActivity): number {
  return compareTimestamp(left.timestamp, right.timestamp) || left.id.localeCompare(right.id)
}

function compareEventsDescending(left: ProjectedActivity, right: ProjectedActivity): number {
  return compareTimestamp(right.timestamp, left.timestamp) || right.id.localeCompare(left.id)
}

function normalizedCorrelationId(value: string): string {
  return value || 'Sin referencia de seguimiento'
}

function hasPayloadDifference(first: ActivityEnvelope, duplicate: ActivityEnvelope): boolean {
  return first.type !== duplicate.type
    || first.version !== duplicate.version
    || first.timestamp !== duplicate.timestamp
    || first.correlationId !== duplicate.correlationId
    || first.causationId !== duplicate.causationId
    || first.source !== duplicate.source
    || JSON.stringify(first.payload ?? null) !== JSON.stringify(duplicate.payload ?? null)
}

function deduplicateEvents(events: ActivityEnvelope[]): {
  events: ActivityEnvelope[]
  diagnostics: DeduplicationDiagnostic[]
} {
  const firstById = new Map<string, ActivityEnvelope>()
  const uniqueEvents: ActivityEnvelope[] = []
  const diagnostics: DeduplicationDiagnostic[] = []

  for (const event of events) {
    const first = firstById.get(event.id)
    if (!first) {
      firstById.set(event.id, event)
      uniqueEvents.push(event)
      continue
    }

    if (hasPayloadDifference(first, event)) {
      diagnostics.push({
        id: event.id,
        firstTimestamp: first.timestamp,
        duplicateTimestamp: event.timestamp,
        reason: 'Se conservó el primer evento; el duplicado tenía campos discrepantes.',
      })
    }
  }

  return { events: uniqueEvents, diagnostics }
}

function buildTitleIndex(events: ActivityEnvelope[]): Map<string, string> {
  const titles = new Map<string, { timestamp: string; title: string }>()

  for (const event of events) {
    const contentId = activityContentId(event)
    const title = metadataTitle(event)
    if (!contentId || !title) {
      continue
    }

    const current = titles.get(contentId)
    if (!current || compareTimestamp(event.timestamp, current.timestamp) >= 0) {
      titles.set(contentId, { timestamp: event.timestamp, title })
    }
  }

  return new Map(Array.from(titles, ([contentId, value]) => [contentId, value.title]))
}

function projectEvent(event: ActivityEnvelope, titles: Map<string, string>): ProjectedActivity {
  const contentId = activityContentId(event)
  const contentReference = activityReference(event)
  const title = contentId ? titles.get(contentId) ?? null : null
  const label = isEditorialActivityType(event.type) ? ACTIVITY_LABELS[event.type] : 'Actividad sin identificar'

  return {
    id: event.id,
    type: event.type,
    version: event.version,
    timestamp: event.timestamp,
    correlationId: event.correlationId,
    causationId: event.causationId,
    source: event.source,
    title,
    contentId,
    contentReference,
    label,
    summary: title ?? contentReference ?? contentId ?? 'Referencia no disponible',
    envelope: event,
  }
}

function isEditorialActivityType(type: string): type is EditorialActivityType {
  return (EDITORIAL_ACTIVITY_TYPES as readonly string[]).includes(type)
}

export function defaultActivityFilters(): ActivityFilters {
  return { ...EMPTY_FILTERS }
}

export function getActivityLabel(type: string): string {
  return isEditorialActivityType(type) ? ACTIVITY_LABELS[type] : 'Actividad sin identificar'
}

export function projectActivityEvents(events: ActivityEnvelope[]): TimelineProjection {
  // Las versiones recientes de M1 y M3 incluyen el módulo en el tipo AMQP.
  const deduplicated = deduplicateEvents(events.map(event => {
    const type = event.type.replace(/^m1\.(?=video\.|metadata\.)|^m3\.(?=publish\.)/, '')
    return isEditorialActivityType(type) ? { ...event, type } : event
  }))
  const editorialEvents = deduplicated.events.filter((event) => event.type !== 'notify.team')
  const titles = buildTitleIndex(editorialEvents)
  const projectedEvents = editorialEvents.map((event) => projectEvent(event, titles))
  const sortedEvents = [...projectedEvents].sort(compareEventsAscending)
  const groupMap = new Map<string, ProjectedActivity[]>()

  for (const event of sortedEvents) {
    const group = groupMap.get(normalizedCorrelationId(event.correlationId)) ?? []
    group.push(event)
    groupMap.set(normalizedCorrelationId(event.correlationId), group)
  }

  const groups = Array.from(groupMap, ([correlationId, groupEvents]) => ({
    correlationId,
    latestTimestamp: [...groupEvents].sort(compareEventsDescending)[0].timestamp,
    events: groupEvents,
  })).sort((left, right) => compareTimestamp(right.latestTimestamp, left.latestTimestamp)
    || left.correlationId.localeCompare(right.correlationId))

  return {
    events: sortedEvents,
    groups,
    diagnostics: deduplicated.diagnostics,
  }
}

export function matchesActivityFilters(event: ProjectedActivity, filters: ActivityFilters): boolean {
  if (filters.type !== 'all' && event.type !== filters.type) {
    return false
  }

  const correlationId = filters.correlationId.trim()
  if (correlationId && event.correlationId !== correlationId) {
    return false
  }

  const query = filters.query.trim().toLocaleLowerCase()
  if (!query) {
    return true
  }

  return [event.title, event.contentId, event.contentReference]
    .filter((value): value is string => Boolean(value))
    .some((value) => value.toLocaleLowerCase().includes(query))
}

export function filterActivityGroups(groups: ActivityGroup[], filters: ActivityFilters): ActivityGroup[] {
  return groups
    .map((group) => ({
      ...group,
      events: group.events.filter((event) => matchesActivityFilters(event, filters)),
    }))
    .filter((group) => group.events.length > 0)
}

export function formatActivityDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return 'Fecha no disponible'
  }

  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date)
}

function safeDetailText(value: string | null): string | null {
  if (!value || value.length > 180 || /authorization|bearer|password|secret|token/i.test(value)) {
    return null
  }

  return value.replace(/\s+/g, ' ').trim()
}

function detailDate(value: string | null): string | null {
  return value ? formatActivityDate(value) : null
}

export function getActivityDetails(activity: ProjectedActivity): ActivityDetailField[] {
  const payload = activity.envelope.payload
  const details: ActivityDetailField[] = [
    { label: 'Fecha', value: formatActivityDate(activity.timestamp) },
    { label: 'Referencia de seguimiento', value: activity.correlationId || 'No disponible' },
  ]

  if (!isEditorialActivityType(activity.type)) {
    if (activity.contentReference) {
      details.push({ label: 'Referencia de contenido', value: activity.contentReference })
    }
    return details
  }

  if (activity.contentId) {
    details.push({ label: 'ID de contenido', value: activity.contentId })
  } else if (activity.contentReference) {
    details.push({ label: 'Referencia de contenido', value: activity.contentReference })
  }

  details.push({ label: 'ID del evento', value: activity.id })
  if (activity.causationId) {
    details.push({ label: 'Causado por', value: activity.causationId })
  }

  if (activity.type === 'video.uploaded') {
    const filename = safeDetailText(readString(payload, ['filename', 'fileName']))
    if (filename) {
      details.push({ label: 'Archivo', value: filename })
    }
  }

  if (activity.type === 'metadata.updated') {
    const version = readNumber(payload, ['version', 'metadata.version'])
    const visibility = safeDetailText(readString(payload, ['visibility', 'metadata.visibility']))
    if (activity.title) {
      details.push({ label: 'Título', value: activity.title })
    }
    if (version !== null) {
      details.push({ label: 'Versión', value: String(version) })
    }
    if (visibility) {
      details.push({ label: 'Visibilidad', value: visibility })
    }
  }

  if (activity.type === 'publish.scheduled') {
    const scheduledAt = detailDate(readString(payload, ['scheduledAt', 'scheduled_at', 'scheduleAt']))
    const destination = safeDetailText(readString(payload, ['destination', 'platform', 'target']))
    details.push({ label: 'Programado para', value: scheduledAt ?? 'No disponible' })
    if (destination) {
      details.push({ label: 'Destino', value: destination })
    }
  }

  if (activity.type === 'publish.completed') {
    const publishedAt = detailDate(readString(payload, ['publishedAt', 'published_at', 'completedAt']))
    const platform = safeDetailText(readString(payload, ['platform', 'destination', 'target']))
    details.push({ label: 'Publicado', value: publishedAt ?? 'No disponible' })
    if (platform) {
      details.push({ label: 'Plataforma', value: platform })
    }
  }

  if (activity.type === 'publish.failed') {
    const errorCode = readString(payload, ['errorCode', 'error_code', 'code'])
    const attempt = readNumber(payload, ['attempt', 'attemptNumber', 'attempt_number'])
    const reason = safeDetailText(readString(payload, ['reason', 'message']))
    details.push({
      label: 'Resultado',
      value: (errorCode && FAILURE_MESSAGES[errorCode]) || 'No se pudo completar la publicación.',
    })
    if (attempt !== null) {
      details.push({ label: 'Intento', value: String(attempt) })
    }
    if (reason) {
      details.push({ label: 'Detalle', value: reason })
    }
  }

  return details
}
