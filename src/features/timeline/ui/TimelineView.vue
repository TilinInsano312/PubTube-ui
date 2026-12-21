<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { AlertCircle, CircleDashed, RefreshCw, Wifi, WifiOff } from '@lucide/vue'
import { Button } from '../../../shared/ui'
import { correlationUuid, fetchActivityHistory } from '../api/activity-history'
import type { ActivitySource } from '../api/activity-source'
import { createGatewayActivitySource } from '../api/gateway-activity-source'
import { formatActivityDate, type ActivityFilters, type ProjectedActivity } from '../model/activity'
import { useTimeline } from '../model/use-timeline'
import ActivityDetail from './ActivityDetail.vue'
import ActivityFiltersView from './ActivityFilters.vue'
import ActivityGroup from './ActivityGroup.vue'

const props = withDefaults(defineProps<{
  historyQuery?: { reference: string }
  source?: ActivitySource
}>(), {
  source: createGatewayActivitySource,
})

const timeline = useTimeline({ source: props.source })
const {
  connectionState,
  diagnostics,
  filters,
  hasStaleData,
  lastActivityAt,
  status,
  visibleGroups,
  visibleQueuedEvents,
} = timeline
const historyReference = ref('')
const historyStatus = ref<'idle' | 'loading' | 'empty' | 'ready' | 'error'>('idle')
const historyMessage = ref('')
let historyRequest: AbortController | undefined

function clearHistory(): void {
  historyRequest?.abort()
  historyRequest = undefined
  if (historyStatus.value !== 'idle') timeline.setFilters({ correlationId: '' })
  historyStatus.value = 'idle'
  historyMessage.value = ''
  timeline.setHistoryEvents([])
  selectedEventId.value = null
  timeline.setDetailOpen(false)
}

async function loadHistory(): Promise<void> {
  clearHistory()
  const reference = historyReference.value.trim().toLowerCase()
  if (!correlationUuid.test(reference)) {
    historyStatus.value = 'error'
    historyMessage.value = 'Ingresa una referencia de seguimiento válida (UUID).'
    return
  }

  const request = new AbortController()
  historyRequest = request
  historyStatus.value = 'loading'
  try {
    const events = await fetchActivityHistory(reference, request.signal)
    if (request.signal.aborted) return
    timeline.setHistoryEvents(events)
    timeline.clearFilters()
    timeline.setFilters({ correlationId: reference })
    historyStatus.value = events.length ? 'ready' : 'empty'
  } catch {
    if (request.signal.aborted) return
    historyStatus.value = 'error'
    historyMessage.value = 'El historial no está disponible. Intenta de nuevo.'
  }
}

const selectedEventId = ref<string | null>(null)
const listShell = ref<HTMLElement | null>(null)
const lastFocusedEventId = ref<string | null>(null)
const savedScrollTop = ref(0)

watch(() => props.historyQuery, (query) => {
  if (!query) return
  historyReference.value = query.reference
  void loadHistory()
}, { immediate: true })

const selectedEvent = computed<ProjectedActivity | null>(() => (
  selectedEventId.value ? timeline.findEvent(selectedEventId.value) : null
))
const isDetailVisible = computed(() => Boolean(selectedEvent.value))
const statusLabel = computed(() => {
  if (connectionState.value === 'reconnecting') {
    return 'Reconectando…'
  }
  if (connectionState.value === 'connecting') {
    return 'Conectando…'
  }
  if (hasStaleData.value || connectionState.value === 'disconnected') {
    return 'Desconectado'
  }
  return 'En directo'
})

function updateFilters(nextFilters: Partial<ActivityFilters>): void {
  timeline.setFilters(nextFilters)
}

function clearFilters(): void {
  clearHistory()
  historyReference.value = ''
  timeline.clearFilters()
}

function findEventElement(eventId: string): HTMLElement | null {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-event-id]'))
    .find((element) => element.dataset.eventId === eventId) ?? null
}

function openDetail(eventId: string): void {
  lastFocusedEventId.value = eventId
  savedScrollTop.value = window.scrollY
  timeline.setDetailOpen(true)
  selectedEventId.value = eventId
}

function closeDetail(): void {
  selectedEventId.value = null
  timeline.setDetailOpen(false)
  void nextTick(() => {
    window.scrollTo({ top: savedScrollTop.value, behavior: 'auto' })
    if (lastFocusedEventId.value) {
      findEventElement(lastFocusedEventId.value)?.focus()
    }
  })
}

function updateScrollPosition(): void {
  const top = window.scrollY || listShell.value?.scrollTop || 0
  timeline.setAtTop(top <= 8)
}

function applyNewActivity(): void {
  timeline.applyQueuedActivity()
  void nextTick(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    listShell.value?.focus()
  })
}

function filterByCorrelation(correlationId: string): void {
  timeline.setFilters({ correlationId })
}

onMounted(() => {
  updateScrollPosition()
  window.addEventListener('scroll', updateScrollPosition, { passive: true })
})

onBeforeUnmount(() => {
  historyRequest?.abort()
  window.removeEventListener('scroll', updateScrollPosition)
})
</script>

<template>
  <div class="timeline-view">
    <header class="timeline-view__header">
      <div>
        <h2>Historial de actividad</h2>
        <p>Consulta los eventos editoriales agrupados por referencia de seguimiento.</p>
      </div>
      <div class="timeline-view__status" :class="{ 'timeline-view__status--stale': hasStaleData }" aria-live="polite">
        <Wifi v-if="!hasStaleData && connectionState !== 'disconnected'" :size="17" aria-hidden="true" />
        <WifiOff v-else :size="17" aria-hidden="true" />
        <span>{{ statusLabel }}</span>
      </div>
    </header>

    <form class="timeline-view__history" @submit.prevent="loadHistory">
      <label for="activity-history-reference">Referencia de seguimiento</label>
      <div>
        <input id="activity-history-reference" v-model="historyReference" maxlength="64" required />
        <Button type="submit" :loading="historyStatus === 'loading'">Consultar historial</Button>
      </div>
      <p v-if="historyStatus === 'loading'" role="status">Consultando historial…</p>
      <p v-else-if="historyStatus === 'empty'" role="status">No se encontraron eventos para esta referencia.</p>
      <p v-else-if="historyStatus === 'error'" role="alert">{{ historyMessage }}</p>
    </form>

    <div v-if="hasStaleData" class="timeline-view__stale" role="status">
      <WifiOff :size="18" aria-hidden="true" />
      <span>La conexión se interrumpió. Conservamos las filas y filtros actuales; pueden estar desactualizados.</span>
      <button type="button" @click="timeline.retry"><RefreshCw :size="16" aria-hidden="true" /> Reintentar</button>
    </div>

    <div v-else-if="status === 'error'" class="timeline-view__error" role="alert">
      <AlertCircle :size="18" aria-hidden="true" />
      <span>{{ timeline.errorMessage.value || 'No se pudo cargar la actividad. Intenta de nuevo.' }}</span>
      <button type="button" @click="timeline.retry"><RefreshCw :size="16" aria-hidden="true" /> Reintentar</button>
    </div>

    <ActivityDetail v-if="isDetailVisible && selectedEvent" :activity="selectedEvent" @back="closeDetail" />

    <template v-else>
      <ActivityFiltersView :filters="filters" @update="updateFilters" @clear="clearFilters" />

      <div
        ref="listShell"
        class="timeline-view__list"
        tabindex="-1"
        :aria-busy="status === 'loading'"
        @scroll="updateScrollPosition"
      >
        <div v-if="status === 'loading'" class="timeline-view__state" role="status">
          <RefreshCw class="timeline-view__spin" :size="20" aria-hidden="true" />
          <strong>Cargando actividad…</strong>
          <span>Conectando con el Gateway.</span>
        </div>

        <div v-else-if="status === 'empty'" class="timeline-view__state" role="status">
          <CircleDashed :size="20" aria-hidden="true" />
          <strong>No hay actividad disponible todavía</strong>
          <span>Cuando llegue un evento editorial aparecerá aquí.</span>
        </div>

        <div v-else-if="visibleGroups.length === 0" class="timeline-view__state" role="status">
          <CircleDashed :size="20" aria-hidden="true" />
          <strong>Sin coincidencias</strong>
          <span>Hay eventos recibidos, pero ninguno coincide con estos filtros.</span>
        </div>

        <div v-else class="timeline-view__groups">
          <ActivityGroup
            v-for="group in visibleGroups"
            :key="group.correlationId"
            :group="group"
            :active-correlation-id="filters.correlationId"
            @select="openDetail"
            @filter-correlation="filterByCorrelation"
          />
        </div>
      </div>

      <div v-if="visibleQueuedEvents.length" class="timeline-view__new" aria-live="polite">
        <span>{{ visibleQueuedEvents.length === 1 ? 'Hay 1 actividad nueva' : `Hay ${visibleQueuedEvents.length} actividades nuevas` }}</span>
        <button type="button" @click="applyNewActivity">Ver actividad nueva</button>
      </div>
    </template>

    <footer class="timeline-view__footer">
      <span v-if="lastActivityAt">Última actividad: {{ formatActivityDate(lastActivityAt) }}</span>
      <span v-else>Sin actividad recibida</span>
      <span v-if="diagnostics.length">Se ignoraron duplicados discrepantes para proteger el historial.</span>
    </footer>
  </div>
</template>

<style scoped>
.timeline-view__history {
  display: grid;
  gap: var(--space-2);
}
.timeline-view__history div {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.timeline-view__history input {
  min-height: var(--control-height-standard);
  padding-inline: var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  font: inherit;
  flex: 1 1 20rem;
  min-width: 0;
}
.timeline-view__history p {
  margin: 0;
}

.timeline-view {
  display: grid;
  gap: var(--space-4);
  margin: 0 auto;
  max-width: var(--layout-dashboard-width);
}

.timeline-view__header {
  align-items: flex-start;
  display: flex;
  gap: var(--space-4);
  justify-content: space-between;
}

.timeline-view h2 {
  font-size: var(--font-size-heading-1);
  line-height: var(--line-height-heading-1);
  margin: var(--space-1) 0;
}

.timeline-view__header p {
  color: var(--color-text-secondary);
  margin: 0;
}

.timeline-view__status {
  align-items: center;
  background: var(--color-status-success-soft);
  border-radius: var(--radius-full);
  color: var(--color-status-success-text);
  display: inline-flex;
  flex: 0 0 auto;
  gap: var(--space-1);
  padding: var(--space-2) var(--space-3);
}

.timeline-view__status--stale {
  background: var(--color-status-warning-soft);
  color: var(--color-status-warning-text);
}

.timeline-view__stale,
.timeline-view__error {
  align-items: flex-start;
  border-radius: var(--radius-md);
  display: flex;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
}

.timeline-view__stale {
  background: var(--color-status-warning-soft);
  color: var(--color-status-warning-text);
}

.timeline-view__error {
  background: var(--color-status-danger-soft);
  color: var(--color-status-danger-text);
}

.timeline-view__stale svg,
.timeline-view__error svg {
  flex: 0 0 auto;
}

.timeline-view__stale button,
.timeline-view__error button {
  align-items: center;
  background: transparent;
  border: 0;
  color: currentColor;
  cursor: pointer;
  display: inline-flex;
  flex: 0 0 auto;
  font-weight: var(--font-weight-semibold);
  gap: var(--space-1);
  margin-left: auto;
  padding: 0;
}

.timeline-view__list {
  min-height: 220px;
  outline: 0;
}

.timeline-view__groups {
  display: grid;
  gap: var(--space-4);
}

.timeline-view__state {
  align-items: center;
  background: var(--color-background-surface);
  border: var(--border-width-default) solid var(--color-border-default);
  border-radius: var(--radius-lg);
  color: var(--color-text-secondary);
  display: grid;
  gap: var(--space-2);
  justify-items: center;
  min-height: 220px;
  padding: var(--space-8);
  text-align: center;
}

.timeline-view__state strong {
  color: var(--color-text-primary);
}

.timeline-view__spin {
  animation: timeline-spin 900ms linear infinite;
}

.timeline-view__new {
  align-items: center;
  background: var(--color-action-primary-soft);
  border: var(--border-width-default) solid var(--color-action-primary-soft-strong);
  border-radius: var(--radius-md);
  color: var(--color-action-primary);
  display: flex;
  gap: var(--space-3);
  justify-content: center;
  padding: var(--space-3) var(--space-4);
}

.timeline-view__new button {
  background: var(--color-action-primary);
  border: 0;
  border-radius: var(--radius-md);
  color: var(--color-action-primary-content);
  cursor: pointer;
  font-weight: var(--font-weight-semibold);
  min-height: var(--control-height-compact);
  padding: 0 var(--space-3);
}

.timeline-view__footer {
  color: var(--color-text-secondary);
  display: flex;
  flex-wrap: wrap;
  font-size: var(--font-size-caption);
  gap: var(--space-3);
  justify-content: space-between;
}

@keyframes timeline-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 650px) {
  .timeline-view__header {
    align-items: stretch;
    flex-direction: column;
  }

  .timeline-view__status {
    justify-content: center;
  }

  .timeline-view__stale,
  .timeline-view__error {
    flex-wrap: wrap;
  }

  .timeline-view__stale button,
  .timeline-view__error button {
    margin-left: var(--space-6);
  }

  .timeline-view__new {
    align-items: stretch;
    flex-direction: column;
    text-align: center;
  }
}
</style>
