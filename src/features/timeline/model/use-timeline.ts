import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { ActivitySource, ActivitySourceObserver, ActivityConnectionState } from '../api/activity-source'
import {
  defaultActivityFilters,
  filterActivityGroups,
  matchesActivityFilters,
  projectActivityEvents,
  type ActivityEnvelope,
  type ActivityFilters,
  type ActivityGroup,
  type ProjectedActivity,
} from './activity'

export type TimelineStatus = 'loading' | 'ready' | 'empty' | 'error'

// El Studio mantiene la vista montada aunque el usuario cambie de sección.
const MAX_EVENTS = 500

export interface UseTimelineOptions {
  source: ActivitySource
}

export function useTimeline({ source }: UseTimelineOptions) {
  const receivedEvents = ref<ActivityEnvelope[]>([])
  const historyEvents = ref<ActivityEnvelope[]>([])
  const queuedEventIds = ref<string[]>([])
  const filters = ref<ActivityFilters>(defaultActivityFilters())
  const connectionState = ref<ActivityConnectionState>('connecting')
  const errorMessage = ref<string | null>(null)
  const isAtTop = ref(true)
  const isDetailOpen = ref(false)
  const diagnostics = ref<string[]>([])
  let subscription: { close: () => void } | null = null

  const queuedIds = computed(() => new Set(queuedEventIds.value))
  const allProjection = computed(() => projectActivityEvents([...receivedEvents.value, ...historyEvents.value]))
  const displayedProjection = computed(() => projectActivityEvents(
    [...receivedEvents.value.filter((event) => !queuedIds.value.has(event.id)), ...historyEvents.value],
  ))
  const visibleGroups = computed(() => filterActivityGroups(displayedProjection.value.groups, filters.value))
  const displayedEvents = computed(() => visibleGroups.value.flatMap((group) => group.events))
  const historyIds = computed(() => new Set(historyEvents.value.map((event) => event.id)))
  const queuedEvents = computed(() => allProjection.value.events.filter((event) =>
    queuedIds.value.has(event.id) && !historyIds.value.has(event.id),
  ))
  const visibleQueuedEvents = computed(() => queuedEvents.value.filter((event) => matchesActivityFilters(event, filters.value)))
  const lastActivityAt = computed(() => {
    const events = allProjection.value.events
    if (events.length === 0) {
      return null
    }

    return [...events].sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp))[0].timestamp
  })
  const status = computed<TimelineStatus>(() => {
    if (displayedProjection.value.events.length === 0) {
      if (connectionState.value === 'disconnected' || errorMessage.value) {
        return 'error'
      }

      if (connectionState.value === 'connected') {
        return 'empty'
      }

      return 'loading'
    }

    return 'ready'
  })
  const hasStaleData = computed(() => Boolean(errorMessage.value) && displayedProjection.value.events.length > 0)

  function appendEvents(events: ActivityEnvelope[]): void {
    if (events.length === 0) {
      return
    }

    const shouldQueue = !isAtTop.value || isDetailOpen.value
    if (shouldQueue) {
      const queued = new Set(queuedEventIds.value)
      for (const event of events) {
        if (!queued.has(event.id)) {
          queued.add(event.id)
        }
      }
      queuedEventIds.value = Array.from(queued)
    }

    receivedEvents.value.push(...events)
    if (receivedEvents.value.length > MAX_EVENTS) {
      receivedEvents.value = receivedEvents.value.slice(-MAX_EVENTS)
      const retained = new Set(receivedEvents.value.map(event => event.id))
      queuedEventIds.value = queuedEventIds.value.filter(id => retained.has(id))
    }
    const nextDiagnostics = projectActivityEvents(receivedEvents.value).diagnostics
    diagnostics.value = nextDiagnostics.map((diagnostic) => diagnostic.reason)
  }

  function connect(): void {
    subscription?.close()
    const observer: ActivitySourceObserver = {
      onEvents: appendEvents,
      onState: (state) => {
        connectionState.value = state
        if (state === 'connected') {
          errorMessage.value = null
        }
      },
      onError: (error) => {
        errorMessage.value = error.message
      },
    }

    subscription = source.subscribe(observer)
  }

  function retry(): void {
    errorMessage.value = null
    connectionState.value = 'reconnecting'
    connect()
  }

  function setFilters(nextFilters: Partial<ActivityFilters>): void {
    filters.value = { ...filters.value, ...nextFilters }
  }

  function clearFilters(): void {
    filters.value = defaultActivityFilters()
  }

  function setAtTop(value: boolean): void {
    isAtTop.value = value
  }

  function setDetailOpen(value: boolean): void {
    isDetailOpen.value = value
  }

  function applyQueuedActivity(): void {
    queuedEventIds.value = []
    isAtTop.value = true
  }

  function findEvent(id: string): ProjectedActivity | null {
    return displayedProjection.value.events.find((event) => event.id === id) ?? null
  }

  onMounted(connect)
  onBeforeUnmount(() => subscription?.close())

  return {
    clearFilters,
    connectionState,
    diagnostics,
    displayedEvents,
    errorMessage,
    filters,
    findEvent,
    hasStaleData,
    lastActivityAt,
    setAtTop,
    setDetailOpen,
    setHistoryEvents(events: ActivityEnvelope[]) { historyEvents.value = events },
    setFilters,
    status,
    visibleGroups,
    visibleQueuedEvents,
    applyQueuedActivity,
    retry,
  }
}

export type TimelineGroupList = ActivityGroup[]
