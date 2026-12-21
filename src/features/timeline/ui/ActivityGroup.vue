<script setup lang="ts">
import { Activity, Filter } from '@lucide/vue'
import { formatActivityDate, type ActivityGroup as TimelineGroup } from '../model/activity'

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
        <span class="activity-group__eyebrow">Referencia de seguimiento</span>
        <code>{{ props.group.correlationId }}</code>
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
        <span class="activity-group__marker" aria-hidden="true"><Activity :size="15" /></span>
        <button
          class="activity-row"
          type="button"
          :data-event-id="event.id"
          :aria-label="`${event.label}: ${event.summary}`"
          @click="emit('select', event.id)"
        >
          <time :datetime="event.timestamp">{{ formatActivityDate(event.timestamp) }}</time>
          <span class="activity-row__copy">
            <strong>{{ event.label }}</strong>
            <span>{{ event.summary }}</span>
          </span>
          <span v-if="event.contentId" class="activity-row__reference">{{ event.contentId }}</span>
        </button>
      </li>
    </ol>
  </article>
</template>

<style scoped>
.activity-group {
  background: var(--color-background-surface);
  border: var(--border-width-default) solid var(--color-border-default);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.activity-group__header {
  align-items: center;
  border-bottom: var(--border-width-default) solid var(--color-border-default);
  display: flex;
  gap: var(--space-3);
  justify-content: space-between;
  padding: var(--space-4);
}

.activity-group__heading {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  min-width: 0;
}

.activity-group__eyebrow {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  width: 100%;
}

.activity-group code {
  color: var(--color-text-primary);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-small);
  overflow-wrap: anywhere;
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
  grid-template-columns: minmax(145px, 0.35fr) minmax(0, 1fr) auto;
  min-width: 0;
  padding: 0;
  text-align: left;
  width: 100%;
}

.activity-row time,
.activity-row__reference {
  color: var(--color-text-secondary);
  font-size: var(--font-size-small);
}

.activity-row__copy {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}

.activity-row__copy strong,
.activity-row__copy span {
  overflow-wrap: anywhere;
}

.activity-row__copy span {
  color: var(--color-text-secondary);
}

.activity-row__reference {
  font-family: var(--font-family-mono);
  max-width: 220px;
  overflow-wrap: anywhere;
  text-align: right;
}

@media (max-width: 650px) {
  .activity-group__header {
    align-items: flex-start;
  }

  .activity-group__event {
    padding-inline: var(--space-3);
  }

  .activity-row {
    align-items: start;
    grid-template-columns: 1fr;
    gap: var(--space-1);
  }

  .activity-row__reference {
    max-width: none;
    text-align: left;
  }
}
</style>
