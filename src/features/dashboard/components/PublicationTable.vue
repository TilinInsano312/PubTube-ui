<script setup lang="ts">
import { CalendarClock, ChevronRight, Video } from '@lucide/vue'
import WorkspaceEmpty from '../../../shared/ui/WorkspaceEmpty.vue'
import { useId } from 'vue'
import { StatusBadge, StatusTab } from '../../../shared/ui'
import type { PublicationListItem, PublicationStatus, PublicationStatusFilter } from '../dashboard.types'

const props = withDefaults(
  defineProps<{
    items: PublicationListItem[]
    loading?: boolean
    activeStatus: PublicationStatusFilter
    counts: Partial<Record<PublicationStatusFilter, number>>
    emptyTitle?: string
    emptyDescription?: string
  }>(),
  {
    loading: false,
    emptyTitle: '',
    emptyDescription: '',
  },
)

const emit = defineEmits<{
  track: [publishId: string]
  select: [status: PublicationStatusFilter]
}>()

const titleId = useId()
const scheduledTime = new Intl.DateTimeFormat('es-ES', {
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
})

const statusMetadata: Record<
  PublicationStatus,
  { label: string; tabLabel: string; tone: 'info' | 'success' | 'danger' }
> = {
  scheduled: { label: 'Programada', tabLabel: 'Programadas', tone: 'info' },
  published: { label: 'Publicada', tabLabel: 'Publicadas', tone: 'success' },
  failed: { label: 'Fallida', tabLabel: 'Fallidas', tone: 'danger' },
}

const tabs: { status: PublicationStatusFilter; label: string }[] = [
  { status: 'all', label: 'Todas' },
  { status: 'scheduled', label: statusMetadata.scheduled.tabLabel },
  { status: 'published', label: statusMetadata.published.tabLabel },
  { status: 'failed', label: statusMetadata.failed.tabLabel },
]

function emptyTitle(): string {
  if (props.emptyTitle) {
    return props.emptyTitle
  }

  if (props.activeStatus === 'all') {
    return 'No hay publicaciones en este período.'
  }

  return `No hay publicaciones ${statusMetadata[props.activeStatus].tabLabel.toLowerCase()} en este período.`
}

function emptyDescription(): string {
  if (props.emptyDescription) {
    return props.emptyDescription
  }

  return props.activeStatus === 'all'
    ? 'Aquí verás los videos que programes. Si ya tienes publicaciones, revisa las fechas seleccionadas.'
    : 'Prueba con otro estado o rango de fechas.'
}
</script>

<template>
  <section class="publication-table" :aria-labelledby="titleId">
    <div class="publication-table__heading">
      <div>
        <h2 :id="titleId" class="publication-table__title">
          Detalle de publicaciones
        </h2>
      </div>
    </div>

    <div class="publication-table__tabs" role="tablist" aria-label="Filtrar publicaciones por estado">
      <StatusTab
        v-for="tab in tabs"
        :key="tab.status"
        :label="tab.label"
        :count="props.counts[tab.status]"
        :active="activeStatus === tab.status"
        :disabled="props.loading"
        @select="emit('select', tab.status)"
      />
    </div>

    <div v-if="props.loading" class="publication-table__loading" role="status" aria-live="polite">
      <span class="publication-table__loading-label">Cargando publicaciones</span>
      <span v-for="row in 3" :key="row" class="publication-table__skeleton-row" aria-hidden="true">
        <span class="publication-table__skeleton-cell publication-table__skeleton-cell--wide"></span>
        <span class="publication-table__skeleton-cell"></span>
        <span class="publication-table__skeleton-cell"></span>
      </span>
    </div>

    <WorkspaceEmpty v-else-if="!props.items.length" class="publication-table__empty"
      :icon="CalendarClock" :title="emptyTitle()" :description="emptyDescription()"
    >
      <slot name="emptyAction" />
    </WorkspaceEmpty>

    <div v-else class="publication-table__scroll">
      <table>
        <caption class="publication-table__caption">
          Publicaciones del período seleccionado
        </caption>
        <thead>
          <tr>
            <th scope="col">Contenido</th>
            <th scope="col">Estado</th>
            <th scope="col">Fecha programada (UTC)</th>
            <th scope="col">Seguimiento</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in props.items" :key="item.id">
            <th scope="row">
              <div class="content">
                <Video :size="17" aria-hidden="true" />
                <span class="publication-table__content-label" :title="item.contentLabel">{{ item.contentLabel }}</span>
              </div>
              <span v-if="item.contentId" class="publication-table__content-id">
                {{ item.contentId }}
              </span>
            </th>
            <td>
              <StatusBadge
                :label="statusMetadata[item.status].label"
                :tone="statusMetadata[item.status].tone"
              />
            </td>
            <td>
              <time :datetime="item.scheduledAt">{{ scheduledTime.format(new Date(item.scheduledAt)) }}</time>
            </td>
            <td>
              <button type="button" class="track" :aria-label="`Ver publicación ${item.id}`" @click="emit('track', item.id)">
                Ver publicación <ChevronRight :size="15" aria-hidden="true" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.publication-table {
  background: var(--color-background-surface);
  border: var(--border-width-default) solid var(--color-border-default);
  border-radius: 12px;
  overflow: hidden;
}

.publication-table__heading {
  padding: var(--space-5) var(--space-5) var(--space-4);
}

.publication-table__title {
  color: var(--color-text-primary);
  font-size: var(--font-size-heading-2);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-heading-2);
  margin: var(--space-1) 0 0;
}

.publication-table__tabs {
  border-bottom: var(--border-width-default) solid var(--color-border-default);
  display: flex;
  gap: var(--space-1);
  overflow-x: auto;
  padding: 0 var(--space-4);
}

.publication-table__scroll {
  overflow-x: auto;
}

table {
  border-collapse: collapse;
  width: 100%;
  text-align: left;
}

th,
td {
  border-bottom: var(--border-width-default) solid var(--color-border-default);
  padding: var(--space-3) var(--space-5);
  vertical-align: middle;
}

thead th {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-semibold);
  background: var(--color-background-canvas);
}

.content, .track { display: flex; align-items: center; gap: var(--space-2); }
.content svg { color: var(--color-action-primary); flex: none; }
tbody tr:hover { background: var(--color-background-canvas); }
th:last-child { text-align: right; }
.track {
  margin-left: auto;
  padding: var(--space-2);
  background: transparent;
  border: 0;
  border-radius: var(--radius-md);
  color: var(--color-action-primary);
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
  white-space: nowrap;
}
.track:hover { background: var(--color-action-primary-soft); }

tbody th {
  color: var(--color-text-primary);
  font-weight: var(--font-weight-semibold);
}

tbody td {
  color: var(--color-text-secondary);
}

tbody tr:last-child th,
tbody tr:last-child td {
  border-bottom: 0;
}

.publication-table__caption {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.publication-table__content-label {
  overflow-wrap: anywhere;
  font-family: var(--font-family-mono);
  font-weight: var(--font-weight-regular);
  font-size: var(--font-size-mono);
}

.publication-table__content-label,
.publication-table__content-id {
  display: block;
}

.publication-table__content-id {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-regular);
  margin-top: var(--space-1);
}

.publication-table__loading {
  padding: var(--space-10) var(--space-5);
  display: grid;
  gap: var(--space-3);
}

.publication-table__loading-label {
  color: var(--color-text-secondary);
  font-size: var(--font-size-small);
}

.publication-table__skeleton-row {
  display: grid;
  gap: var(--space-4);
  grid-template-columns: 2fr 1fr 1fr;
}

.publication-table__skeleton-cell {
  background: var(--color-background-sunken);
  border-radius: var(--radius-sm);
  display: block;
  height: var(--space-4);
}

.publication-table__skeleton-cell--wide {
  min-width: var(--space-16);
}

.publication-table__tabs :deep([aria-selected="true"] span:last-child:not(:first-child)) {
  background: var(--color-action-primary-soft);
  color: var(--color-action-primary);
}
@media (max-width: 780px) {
  thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
  table, tbody { display: block; }
  tbody tr {
    display: grid;
    align-items: center;
    grid-template-columns: minmax(0, 1fr) auto;
    padding: var(--space-4);
    gap: var(--space-2);
  }
  tbody tr + tr { border-top: 1px solid var(--color-border-default); }
  tbody th, tbody td { border: 0; padding: 0; }
  tbody th { grid-column: 1 / -1; }
  td:nth-child(3) { font-size: var(--font-size-caption); grid-row: 3; }
  time::after { content: ' UTC'; }
  td:last-child { grid-column: 2; grid-row: 2 / 4; }
  .track { font-size: var(--font-size-small); padding-inline: 0; gap: 0; }
}
@media (max-width: 540px) {
  .publication-table__heading { padding: var(--space-4); }
  .publication-table__title { font-size: var(--font-size-heading-3); }
  .publication-table__tabs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 0 var(--space-3) var(--space-3);
  }
  .publication-table__tabs :deep(button) {
    justify-content: center;
    padding: 0;
    font-size: var(--font-size-caption);
    border: 0;
    border-radius: var(--radius-md);
    gap: var(--space-1);
  }
  .publication-table__tabs :deep([aria-selected="true"]) { background: var(--color-action-primary-soft); }
}
</style>
