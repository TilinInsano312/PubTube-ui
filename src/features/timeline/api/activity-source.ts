import type { ActivityEnvelope } from '../model/activity'

export type ActivityConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected'

export interface ActivitySourceObserver {
  onEvents: (events: ActivityEnvelope[]) => void
  onState: (state: ActivityConnectionState) => void
  onError: (error: Error) => void
}

export interface ActivitySubscription {
  close: () => void
}

export interface ActivitySource {
  subscribe: (observer: ActivitySourceObserver) => ActivitySubscription
}

export interface MockActivitySourceOptions {
  initialEvents?: ActivityEnvelope[]
  initialDelay?: number
  followUpEvent?: ActivityEnvelope | null
  followUpDelay?: number
  failInitial?: boolean
}

export const MOCK_ACTIVITY_EVENTS: ActivityEnvelope[] = [
  {
    id: 'activity-upload-101',
    type: 'video.uploaded',
    version: 1,
    timestamp: '2026-12-08T14:00:00.000Z',
    correlationId: 'corr-demo-101',
    causationId: null,
    source: 'module1.content',
    payload: {
      contentId: 'content-101',
      videoReference: 'introduccion-pubtube.mp4',
      filename: 'introduccion-pubtube.mp4',
    },
  },
  {
    id: 'activity-metadata-101',
    type: 'metadata.updated',
    version: 1,
    timestamp: '2026-12-08T14:02:00.000Z',
    correlationId: 'corr-demo-101',
    causationId: 'activity-upload-101',
    source: 'module1.content',
    payload: {
      contentId: 'content-101',
      title: 'Introducción a PubTube',
      version: 2,
      visibility: 'unlisted',
    },
  },
  {
    id: 'activity-scheduled-101',
    type: 'publish.scheduled',
    version: 1,
    timestamp: '2026-12-08T14:04:00.000Z',
    correlationId: 'corr-demo-101',
    causationId: 'activity-metadata-101',
    source: 'module3.publisher',
    payload: {
      contentId: 'content-101',
      scheduledAt: '2026-12-09T09:00:00.000Z',
      destination: 'YouTube',
    },
  },
  {
    id: 'activity-failed-202',
    type: 'publish.failed',
    version: 1,
    timestamp: '2026-12-08T16:18:00.000Z',
    correlationId: 'corr-demo-202',
    causationId: 'activity-scheduled-202',
    source: 'module3.publisher',
    payload: {
      contentId: 'content-202',
      videoReference: 'batch-render.mp4',
      errorCode: 'QUOTA_EXCEEDED',
      attempt: 2,
    },
  },
  {
    id: 'activity-notify-202',
    type: 'notify.team',
    version: 1,
    timestamp: '2026-12-08T16:19:00.000Z',
    correlationId: 'corr-demo-202',
    causationId: 'activity-failed-202',
    source: 'module4.notifications',
    payload: {
      contentId: 'content-202',
      recipientCount: 3,
    },
  },
  {
    id: 'activity-unknown-303',
    type: 'editorial.unknown',
    version: 1,
    timestamp: '2026-12-08T17:00:00.000Z',
    correlationId: 'corr-demo-303',
    causationId: null,
    source: 'module2.events',
    payload: {
      contentId: 'content-303',
      videoReference: 'referencia-desconocida.mp4',
      privateField: 'no debe aparecer en la UI',
    },
  },
]

export const MOCK_FOLLOW_UP_EVENT: ActivityEnvelope = {
  id: 'activity-completed-101',
  type: 'publish.completed',
  version: 1,
  timestamp: '2026-12-08T18:30:00.000Z',
  correlationId: 'corr-demo-101',
  causationId: 'activity-scheduled-101',
  source: 'module3.publisher',
  payload: {
    contentId: 'content-101',
    publishedAt: '2026-12-08T18:30:00.000Z',
    platform: 'YouTube',
  },
}

export class MockActivitySource implements ActivitySource {
  private readonly initialEvents: ActivityEnvelope[]
  private readonly initialDelay: number
  private readonly followUpEvent: ActivityEnvelope | null
  private readonly followUpDelay: number
  private readonly failInitial: boolean
  private readonly observers = new Set<ActivitySourceObserver>()
  private readonly timers = new Set<ReturnType<typeof setTimeout>>()
  private followUpScheduled = false

  constructor(options: MockActivitySourceOptions = {}) {
    this.initialEvents = options.initialEvents ?? MOCK_ACTIVITY_EVENTS
    this.initialDelay = options.initialDelay ?? 0
    this.followUpEvent = options.followUpEvent === undefined ? MOCK_FOLLOW_UP_EVENT : options.followUpEvent
    this.followUpDelay = options.followUpDelay ?? 4000
    this.failInitial = options.failInitial ?? false
  }

  subscribe(observer: ActivitySourceObserver): ActivitySubscription {
    this.observers.add(observer)
    observer.onState('connecting')

    const timer = setTimeout(() => {
      this.timers.delete(timer)
      if (!this.observers.has(observer)) {
        return
      }

      if (this.failInitial) {
        observer.onError(new Error('No se pudo conectar con la fuente de actividad.'))
        observer.onState('disconnected')
        return
      }

      observer.onState('connected')
      observer.onEvents(this.initialEvents)
      this.scheduleFollowUp()
    }, this.initialDelay)
    this.timers.add(timer)

    return {
      close: () => {
        this.observers.delete(observer)
      },
    }
  }

  emit(event: ActivityEnvelope): void {
    for (const observer of this.observers) {
      observer.onEvents([event])
    }
  }

  fail(message = 'La conexión con la fuente de actividad se interrumpió.'): void {
    const error = new Error(message)
    for (const observer of this.observers) {
      observer.onError(error)
      observer.onState('disconnected')
    }
  }

  reconnect(): void {
    for (const observer of this.observers) {
      observer.onState('reconnecting')
      const timer = setTimeout(() => {
        this.timers.delete(timer)
        if (!this.observers.has(observer)) {
          return
        }

        observer.onState('connected')
      }, this.initialDelay)
      this.timers.add(timer)
    }
  }

  close(): void {
    this.observers.clear()
    for (const timer of this.timers) {
      clearTimeout(timer)
    }
    this.timers.clear()
  }

  private scheduleFollowUp(): void {
    if (this.followUpScheduled || !this.followUpEvent) {
      return
    }

    this.followUpScheduled = true
    const timer = setTimeout(() => {
      this.timers.delete(timer)
      if (this.followUpEvent) {
        this.emit(this.followUpEvent)
      }
    }, this.followUpDelay)
    this.timers.add(timer)
  }
}

export function createMockActivitySource(options: MockActivitySourceOptions = {}): MockActivitySource {
  return new MockActivitySource(options)
}

// Integration boundary for the real SSE adapter (T1/T2): T1 must confirm the
// authenticated stream URL, X-Correlation-Id/Bearer strategy, initial delivery,
// reconnection and replay semantics; T2 must confirm the exact envelope fields,
// event ordering and duplicate behavior returned by the event history. Native
// EventSource cannot attach a Bearer header, so this UI keeps credentials out
// of VITE_* and injects only a source that implements ActivitySource. The mock
// remains the active source for now.
