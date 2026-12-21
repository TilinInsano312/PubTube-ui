<script setup lang="ts">
import { RotateCcw, Search } from '@lucide/vue'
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
      <label for="activity-type">Tipo de actividad</label>
      <select id="activity-type" :value="props.filters.type" @change="updateType">
        <option value="all">Todos los tipos</option>
        <option v-for="type in EDITORIAL_ACTIVITY_TYPES" :key="type" :value="type">
          {{ getActivityLabel(type) }}
        </option>
      </select>
    </div>

    <div class="activity-filters__field activity-filters__field--search">
      <label for="activity-query">Título o referencia</label>
      <Search :size="16" aria-hidden="true" />
      <input
        id="activity-query"
        type="search"
        :value="props.filters.query"
        placeholder="Buscar contenido o referencia"
        @input="updateQuery"
      />
    </div>

    <div v-if="props.filters.correlationId" class="activity-filters__field activity-filters__field--correlation">
      <label for="activity-correlation">Referencia filtrada</label>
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
      <RotateCcw :size="15" aria-hidden="true" /> Limpiar
    </button>
  </section>
</template>

<style scoped>
.activity-filters {
  align-items: end;
  background: var(--color-background-surface);
  border: var(--border-width-default) solid var(--color-border-default);
  border-radius: 12px;
  display: grid;
  gap: var(--space-3);
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto;
  padding: var(--space-4) var(--space-5);
}

.activity-filters__field {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
}

.activity-filters__field label {
  color: var(--color-text-secondary);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-semibold);
}

.activity-filters__field input,
.activity-filters__field select {
  background: var(--color-background-surface);
  border: var(--border-width-default) solid var(--color-border-default);
  border-radius: var(--radius-md);
  min-height: var(--control-height-standard);
  min-width: 0;
  padding: 0 var(--space-3);
}

.activity-filters__field span {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.activity-filters__field--search { position: relative; }
.activity-filters__field--search svg { position: absolute; left: var(--space-3); bottom: var(--space-3); color: var(--color-text-secondary); }
.activity-filters__field--search input { padding-left: 36px; }
.activity-filters__clear {
  display: inline-flex;
  gap: var(--space-2);
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 0;
  color: var(--color-action-primary);
  cursor: pointer;
  font-weight: var(--font-weight-semibold);
  min-height: var(--control-height-standard);
  padding: 0 var(--space-2);
}

.activity-filters__field--correlation { grid-column: 1 / -1; grid-row: 2; }
.activity-filters__clear:hover { background: var(--color-action-primary-soft); border-radius: var(--radius-md); }
@media (max-width: 700px) {
  .activity-filters { grid-template-columns: minmax(0, 1fr) auto; padding: var(--space-4); }
  .activity-filters__field--search { grid-column: 1 / -1; grid-row: 1; }
  .activity-filters__field--correlation { grid-row: 3; }
}
</style>
