<script setup lang="ts">
import { ref } from 'vue'
import { CalendarDays, ChevronDown, RotateCcw } from '@lucide/vue'
import { Button, DateField, IconButton } from '../../../shared/ui'

withDefaults(
  defineProps<{
    from: string
    to: string
    disabled?: boolean
    fromError?: string
    toError?: string
  }>(),
  {
    disabled: false,
    fromError: '',
    toError: '',
  },
)

const expanded = ref(false)
const emit = defineEmits<{
  'update:from': [value: string]
  'update:to': [value: string]
  apply: []
  reset: []
}>()
</script>

<template>
  <section class="dashboard-filters" aria-label="Fecha programada (UTC)">
    <div class="dashboard-filters__heading">
      <h2 class="dashboard-filters__title">
        <CalendarDays :size="17" aria-hidden="true" /> Fecha programada (UTC)
      </h2>
      <button class="toggle" type="button" aria-controls="date-controls" :aria-expanded="expanded" @click="expanded = !expanded">
        <CalendarDays :size="17" aria-hidden="true" />
        {{ from || to ? 'Fechas seleccionadas (UTC)' : 'Filtrar por fecha (UTC)' }}
        <ChevronDown :size="16" aria-hidden="true" />
      </button>
      <IconButton
        :icon="RotateCcw"
        label="Restablecer filtros"
        title="Restablecer filtros"
        size="small"
        :disabled="disabled"
        @click="emit('reset')"
      />
    </div>

    <div id="date-controls" class="dashboard-filters__controls" :class="{ expanded }">
      <DateField
        id="dashboard-date-from"
        label="Desde"
        :model-value="from"
        :disabled="disabled"
        :error="fromError"
        @update:model-value="emit('update:from', $event)"
      />
      <DateField
        id="dashboard-date-to"
        label="Hasta"
        :model-value="to"
        :disabled="disabled"
        :error="toError"
        @update:model-value="emit('update:to', $event)"
      />
      <Button variant="primary" :disabled="disabled" @click="emit('apply')">
        Aplicar
      </Button>
    </div>
  </section>
</template>

<style scoped>
.dashboard-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3) var(--space-6);
  padding: var(--space-4) var(--space-5);
  border: 1px solid var(--color-border-default);
  background: var(--color-background-surface);
  border-radius: 12px;
}
.dashboard-filters__heading, .dashboard-filters__title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  font-size: var(--font-size-body);
}
.dashboard-filters__title svg { color: var(--color-action-primary); }
.dashboard-filters__controls {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
  align-items: end;
  gap: var(--space-3);
  flex: 1 1 460px;
  min-width: 0;
}
.dashboard-filters__controls :deep(input) { min-width: 0; }
.toggle { display: none; }
@media (max-width: 780px) {
  .dashboard-filters__title, .dashboard-filters__controls:not(.expanded) { display: none; }
  .toggle {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: 0;
    min-height: var(--control-height-compact);
    border: 0;
    background: transparent;
    font-weight: var(--font-weight-semibold);
    text-align: left;
    color: var(--color-text-primary);
  }
  .toggle svg { color: var(--color-action-primary); flex: none; }
  .toggle[aria-expanded="true"] svg:last-child { transform: rotate(180deg); }
  .dashboard-filters { padding: var(--space-3) var(--space-4); }
  .dashboard-filters__heading { width: 100%; justify-content: space-between; }
}
@media (max-width: 510px) {
  .dashboard-filters__controls { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2); }
  .dashboard-filters__controls :deep(.ui-button) { grid-column: 1 / -1; }
  .dashboard-filters__controls :deep(input) { padding-inline: var(--space-1); font-size: var(--font-size-small); }
}
@media (max-width: 360px) {
  .dashboard-filters__controls { grid-template-columns: minmax(0, 1fr); }
}
</style>
