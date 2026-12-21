<script setup lang="ts">
import {
  EDITORIAL_ACTIVITY_TYPES,
  getActivityLabel,
  type ActivityFilterType,
  type ActivityFilters as TimelineFilters,
} from '../model/activity'

const props = defineProps<{
  filters: TimelineFilters
}>()

const emit = defineEmits<{
  update: [filters: Partial<TimelineFilters>]
  clear: []
}>()

function updateType(event: Event): void {
  emit('update', { type: (event.target as HTMLSelectElement).value as ActivityFilterType })
}

function updateQuery(event: Event): void {
  emit('update', { query: (event.target as HTMLInputElement).value })
}

function updateCorrelationId(event: Event): void {
  emit('update', { correlationId: (event.target as HTMLInputElement).value })
}
</script>

<template>
  <section class="activity-filters" aria-label="Filtros de actividad">
    <div class="activity-filters__field">
      <label for="activity-type">Tipo</label>
      <select id="activity-type" :value="props.filters.type" @change="updateType">
        <option value="all">Todos los tipos</option>
        <option v-for="type in EDITORIAL_ACTIVITY_TYPES" :key="type" :value="type">
          {{ getActivityLabel(type) }}
        </option>
      </select>
    </div>

    <div class="activity-filters__field activity-filters__field--search">
      <label for="activity-query">Título o referencia</label>
      <input
        id="activity-query"
        type="search"
        :value="props.filters.query"
        placeholder="Buscar contenido o referencia"
        @input="updateQuery"
      />
    </div>

    <div v-if="props.filters.correlationId" class="activity-filters__field activity-filters__field--correlation">
      <label for="activity-correlation">Referencia de seguimiento</label>
      <input
        id="activity-correlation"
        type="text"
        :value="props.filters.correlationId"
        aria-describedby="activity-correlation-help"
        @input="updateCorrelationId"
      />
      <span id="activity-correlation-help">Coincidencia exacta</span>
    </div>

    <button class="activity-filters__clear" type="button" @click="emit('clear')">
      Limpiar
    </button>
  </section>
</template>

<style scoped>
.activity-filters {
  align-items: end;
  background: var(--color-background-surface);
  border: var(--border-width-default) solid var(--color-border-default);
  border-radius: var(--radius-lg);
  display: grid;
  gap: var(--space-3);
  grid-template-columns: minmax(160px, 0.65fr) minmax(220px, 1fr) minmax(220px, 1fr) auto;
  padding: var(--space-4);
}

.activity-filters__field {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}

.activity-filters__field label {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-semibold);
}

.activity-filters__field input,
.activity-filters__field select {
  background: var(--color-background-surface);
  border: var(--border-width-default) solid var(--color-border-strong);
  border-radius: var(--radius-md);
  min-height: var(--control-height-standard);
  min-width: 0;
  padding: 0 var(--space-3);
}

.activity-filters__field span {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.activity-filters__clear {
  background: transparent;
  border: 0;
  color: var(--color-action-primary);
  cursor: pointer;
  font-weight: var(--font-weight-semibold);
  min-height: var(--control-height-standard);
  padding: 0 var(--space-2);
}

@media (min-width: 761px) {
  .activity-filters:not(:has(.activity-filters__field--correlation)) {
    grid-template-columns: minmax(160px, .65fr) minmax(220px, 1fr) auto;
  }
}

@media (max-width: 760px) {
  .activity-filters {
    align-items: stretch;
    grid-template-columns: 1fr 1fr;
  }

  .activity-filters__field--search,
  .activity-filters__field--correlation {
    grid-column: 1 / -1;
  }

  .activity-filters__clear {
    justify-self: start;
  }
}

@media (max-width: 420px) {
  .activity-filters {
    grid-template-columns: 1fr;
  }

  .activity-filters__field--search,
  .activity-filters__field--correlation {
    grid-column: auto;
  }
}
</style>
