<script setup lang="ts">
import { Activity, CheckCircle2, ChevronRight, CircleX, Clock3, FilePenLine, Filter, Upload } from '@lucide/vue'
import { formatActivityDate, type ActivityGroup as TimelineGroup } from '../model/activity'

const markers: Record<string, typeof Activity> = {
  'video.uploaded': Upload,
  'metadata.updated': FilePenLine,
  'publish.scheduled': Clock3,
  'publish.completed': CheckCircle2,
  'publish.failed': CircleX,
}

const props = defineProps<{
  group: TimelineGroup
  activeCorrelationId: string
}>()

const emit = defineEmits<{
  select: [id: string]
  filterCorrelation: [correlationId: string]
}>()
</script>

<template>
  <article class="activity-group">
    <header class="activity-group__header">
      <div class="activity-group__heading">
        <span class="activity-group__eyebrow">Seguimiento</span>
        <code :title="props.group.correlationId">{{ props.group.correlationId }}</code>
        <span class="activity-group__count">{{ props.group.events.length }} {{ props.group.events.length === 1 ? 'actividad' : 'actividades' }}</span>
      </div>
      <button
        class="activity-group__filter"
        type="button"
        :aria-pressed="props.activeCorrelationId === props.group.correlationId"
        :aria-label="`Filtrar por ${props.group.correlationId}`"
        @click="emit('filterCorrelation', props.group.correlationId)"
      >
        <Filter :size="15" aria-hidden="true" />
        <span>{{ props.activeCorrelationId === props.group.correlationId ? 'Filtro activo' : 'Filtrar' }}</span>
      </button>
    </header>

    <ol class="activity-group__events">
      <li v-for="event in props.group.events" :key="event.id" class="activity-group__event">
        <span class="activity-group__marker" :data-type="event.type" aria-hidden="true">
          <component :is="markers[event.type] ?? Activity" :size="17" />
        </span>
        <button
          class="activity-row"
          type="button"
          :data-event-id="event.id"
          :aria-label="`${event.label}: ${event.summary}`"
          @click="emit('select', event.id)"
        >
          <span class="activity-row__copy">
            <strong>{{ event.label }}</strong>
            <span>{{ event.summary }}</span>
          </span>
          <time :datetime="event.timestamp">{{ formatActivityDate(event.timestamp) }}</time>
          <ChevronRight :size="16" aria-hidden="true" />
        </button>
      </li>
    </ol>
  </article>
</template>

<style scoped>
.activity-group {
  background: var(--color-background-surface);
  border: var(--border-width-default) solid var(--color-border-default);
  border-radius: 12px;
  overflow: hidden;
}

.activity-group__header {
  align-items: center;
  border-bottom: var(--border-width-default) solid var(--color-border-default);
  display: flex;
  gap: var(--space-3);
  justify-content: space-between;
  background: var(--color-background-canvas);
  padding: var(--space-3) var(--space-5);
}

.activity-group__heading {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.activity-group__eyebrow {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  white-space: nowrap;
}

.activity-group code {
  color: var(--color-text-primary);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-small);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.activity-group__count {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.activity-group__filter {
  align-items: center;
  background: var(--color-action-primary-soft);
  border: 0;
  border-radius: var(--radius-md);
  color: var(--color-action-primary);
  cursor: pointer;
  display: inline-flex;
  flex: 0 0 auto;
  gap: var(--space-1);
  min-height: var(--control-height-compact);
  padding: 0 var(--space-2);
}

.activity-group__events {
  list-style: none;
  margin: 0;
  padding: 0;
}

.activity-group__event {
  align-items: stretch;
  display: flex;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
}

.activity-group__event + .activity-group__event {
  border-top: var(--border-width-default) solid var(--color-border-default);
}

.activity-group__marker {
  align-items: center;
  background: var(--color-action-primary-soft);
  border-radius: var(--radius-full);
  color: var(--color-action-primary);
  display: inline-flex;
  flex: 0 0 auto;
  height: var(--space-8);
  justify-content: center;
  margin-top: var(--space-1);
  width: var(--space-8);
}

.activity-row {
  align-items: center;
  background: transparent;
  border: 0;
  color: inherit;
  cursor: pointer;
  display: grid;
  gap: var(--space-3);
  grid-template-columns: minmax(0, 1fr) auto auto;
  min-width: 0;
  padding: 0;
  text-align: left;
  width: 100%;
}

.activity-row time,
.activity-row svg {
  color: var(--color-text-secondary);
  font-size: var(--font-size-small);
}

.activity-row__copy {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}

.activity-row__copy span {
  color: var(--color-text-secondary);
}

.activity-row__copy strong, .activity-row__copy span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.activity-group__event:hover { background: var(--color-primary-50); }
.activity-group__count { white-space: nowrap; }
.activity-group__marker[data-type="publish.completed"] { background: var(--color-success-soft); color: var(--color-success-text); }
.activity-group__marker[data-type="publish.failed"] { background: var(--color-danger-soft); color: var(--color-danger-text); }
.activity-group__marker[data-type="publish.scheduled"] { background: var(--color-info-soft); color: var(--color-info-text); }
.activity-group__filter[aria-pressed="true"] { background: var(--color-action-primary); color: var(--color-surface); }
@media (max-width: 650px) {
  .activity-group__header, .activity-group__event { padding-inline: var(--space-3); }
  .activity-group__heading {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0 var(--space-2);
  }
  .activity-group code { grid-row: 2; grid-column: 1 / -1; font-size: var(--font-size-caption); }
  .activity-row { grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-1); }
  .activity-row svg { grid-column: 2; grid-row: 1 / 3; }
  .activity-row time { font-size: var(--font-size-caption); }
}
</style>
