import { createParser } from 'eventsource-parser'
import { apiFetch, ApiError } from '../../../shared/api/http'

export interface Notification {
  id: string
  recipient: string
  channel: string
  subject: string
  body: string
  read: boolean
  created_at: string
}

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const path = '/api/notifications'

function valid(item: Notification, user: string): boolean {
  return !!item && typeof item.id === 'string' && uuid.test(item.id) &&
    item.recipient === user && uuid.test(user) && typeof item.read === 'boolean' &&
    typeof item.channel === 'string' && typeof item.subject === 'string' &&
    typeof item.body === 'string' && typeof item.created_at === 'string' &&
    Number.isFinite(Date.parse(item.created_at))
}

async function request(url: string, signal: AbortSignal, headers?: Headers) {
  signal.throwIfAborted()
  const response = await apiFetch(url, { signal, headers, cache: 'no-store' })
  if (response.status !== 200) {
    void response.body?.cancel()
    throw new ApiError('Notificaciones', response.status, {
      retryAfter: response.headers.get('retry-after'),
    })
  }
  return response
}

export async function historyPage(user: string, offset: number, signal: AbortSignal) {
  const response = await request(path + '?limit=100&offset=' + offset, signal)
  const result = await response.json()
  const items: Notification[] = result?.data?.notifications
  if (result?.status !== 'ok' || !Array.isArray(items) || !items.every(item => valid(item, user))) {
    throw new Error('Historial inválido')
  }
  return items
}

export async function openStream(cursor: string, signal: AbortSignal) {
  const headers = new Headers({ Accept: 'text/event-stream' })
  if (uuid.test(cursor)) headers.set('Last-Event-ID', cursor)
  const response = await request(path + '/stream', signal, headers)
  if (!response.body || response.headers.get('content-type')?.split(';')[0]?.trim() !== 'text/event-stream') {
    void response.body?.cancel()
    throw new Error('Flujo inválido')
  }
  return response.body
}

export async function consume(stream: ReadableStream<Uint8Array>, user: string,
  receive: (item: Notification) => void, heartbeat: () => void) {
  const parser = createParser({
    onComment(comment) {
      if (comment.trim() === 'heartbeat') heartbeat()
    },
    onEvent({ event, data, id }) {
      if (event !== 'notification') return
      let item: Notification
      try { item = JSON.parse(data) } catch { return }
      if (valid(item, user) && item.id === id) receive(item)
    },
  })
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return
      parser.feed(decoder.decode(value, { stream: true }))
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
