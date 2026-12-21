<script setup lang="ts">
import { Download, FileClock, RefreshCw } from '@lucide/vue'
import WorkspaceHeading from '../../shared/ui/WorkspaceHeading.vue'
import { computed, onActivated, reactive, ref } from 'vue'
import type { DashboardErrorCode } from '../../api/dashboard.types'
import { Button, IconButton } from '../../shared/ui'
import { exportReport } from '../../api/reports.api'
import ReportsPanel from './ReportsPanel.vue'
import DashboardFilters from './components/DashboardFilters.vue'
import KpiSummary from './components/KpiSummary.vue'
import PublicationTable from './components/PublicationTable.vue'
import type { DashboardDateFilters, PublicationStatusFilter } from './dashboard.types'
import { useDashboardCounts } from './useDashboardCounts'

const emit = defineEmits<{ track: [publishId: string | null] }>()

const defaultFilters: DashboardDateFilters = {
  from: '',
  to: '',
}

const exporting = ref(false)
const exportError = ref('')
const showReports = ref(false)
const filters = reactive<DashboardDateFilters>({ ...defaultFilters })
const dashboard = useDashboardCounts()
const counts = dashboard.counts
const pageSize = 50
const appliedDates = ref<DashboardDateFilters>({ ...defaultFilters })
const activeStatus = ref<PublicationStatusFilter>('all')
const offset = ref(0)
const items = computed(() => (counts.value.items ?? []).map(row => ({
  id: row.publication_id,
  contentLabel: row.content_id,
  status: row.state,
  scheduledAt: row.scheduled_at,
})))
const total = computed(() => counts.value.scheduled + counts.value.published + counts.value.failed)
const rowTotal = computed(() => dashboard.detailTotal.value ?? total.value)
const tabCounts = computed(() => activeStatus.value === 'all'
  ? { all: total.value, scheduled: counts.value.scheduled, published: counts.value.published, failed: counts.value.failed }
  : { [activeStatus.value]: total.value })

const errorCopy: Record<DashboardErrorCode, { title: string; description: string }> = {
  UNAUTHORIZED: {
    title: 'Dashboard no autorizado',
    description: 'No tienes autorización para consultar los conteos de publicaciones.',
  },
  INVALID_DATE_RANGE: {
    title: 'Revisa el rango de fechas seleccionado.',
    description: 'Selecciona un rango válido e inténtalo nuevamente.',
  },
  RATE_LIMIT_EXCEEDED: {
    title: 'Se realizaron demasiadas solicitudes.',
    description: 'Intenta nuevamente en unos momentos.',
  },
  DASHBOARD_ERROR: {
    title: 'No pudimos cargar el dashboard.',
    description: 'Intenta nuevamente.',
  },
  DASHBOARD_UNAVAILABLE: {
    title: 'Dashboard no disponible',
    description: 'Los datos de publicaciones no están disponibles en este momento.',
  },
  DASHBOARD_NOT_SYNCHRONIZED: {
    title: 'Dashboard pendiente de sincronización',
    description: 'Los datos de publicaciones aparecerán cuando termine la sincronización.',
  },
  DASHBOARD_TIMEOUT: {
    title: 'No pudimos cargar el dashboard.',
    description: 'Intenta nuevamente.',
  },
  NETWORK_ERROR: {
    title: 'No pudimos conectar con el dashboard.',
    description: 'Comprueba la conexión e inténtalo nuevamente.',
  },
  INVALID_RESPONSE: {
    title: 'No pudimos interpretar la respuesta del dashboard.',
    description: 'Intenta nuevamente.',
  },
}

const dateRangeError = computed(() => {
  if (!filters.from || !filters.to || filters.from <= filters.to) {
    return ''
  }

  return 'La fecha Desde debe ser anterior o igual a Hasta.'
})

const isBusy = computed(
  () => dashboard.state.value === 'idle' || dashboard.isLoading.value,
)

const isError = computed(() => dashboard.state.value === 'error')

const currentErrorCopy = computed(
  () => errorCopy[dashboard.error.value?.code ?? 'NETWORK_ERROR'],
)

const totalsOnly = computed(() => !isBusy.value && counts.value.items === undefined)

async function loadDashboard(): Promise<void> {
  await dashboard.load({
    from: appliedDates.value.from || undefined,
    to: appliedDates.value.to || undefined,
    state: activeStatus.value === 'all' ? undefined : activeStatus.value,
    limit: pageSize,
    offset: offset.value,
  })
  if (isError.value || isBusy.value) return
  if (counts.value.items === undefined) {
    offset.value = 0
  } else if (offset.value > 0 && offset.value >= rowTotal.value) {
    offset.value = 0
    await loadDashboard()
  }
}

async function downloadPdf(): Promise<void> {
  exporting.value = true
  exportError.value = ''
  try {
    await exportReport({ from: appliedDates.value.from || undefined, to: appliedDates.value.to || undefined,
      state: activeStatus.value === 'all' ? undefined : activeStatus.value })
  } catch (error) { exportError.value = error instanceof Error ? error.message : 'No se pudo generar el PDF.' }
  finally { exporting.value = false }
}

function applyFilters(): void {
  if (dateRangeError.value) return
  appliedDates.value = { ...filters }
  offset.value = 0
  void loadDashboard()
}

function resetFilters(): void {
  Object.assign(filters, defaultFilters)
  activeStatus.value = 'all'
  applyFilters()
}

function selectStatus(status: PublicationStatusFilter): void {
  if (activeStatus.value === status) return
  activeStatus.value = status
  offset.value = 0
  void loadDashboard()
}

function changePage(nextOffset: number): void {
  offset.value = nextOffset
  void loadDashboard()
}

onActivated(() => {
  void loadDashboard()
})
</script>

<template>
  <div class="dashboard-workspace">
    <WorkspaceHeading title="Resumen de publicaciones">
      <template #status>
        <IconButton :icon="RefreshCw" label="Actualizar dashboard" title="Actualizar dashboard"
          size="small" :loading="isBusy" @click="loadDashboard()"
        />
      </template>
      <Button variant="secondary" :aria-expanded="showReports" @click="showReports = !showReports">
        <FileClock :size="16" aria-hidden="true" />{{ showReports ? 'Ocultar informes' : 'Gestionar informes' }}
      </Button>
      <Button :disabled="isBusy || isError || exporting" @click="downloadPdf">
        <Download :size="16" aria-hidden="true" />{{ exporting ? 'Generando…' : 'Exportar PDF' }}
      </Button>
    </WorkspaceHeading>
    <p v-if="exportError" role="alert">{{ exportError }}</p>
    <ReportsPanel v-if="showReports" />

    <KpiSummary v-if="!isError" :counts="counts" :loading="isBusy" />

    <DashboardFilters
      :from="filters.from"
      :to="filters.to"
      :disabled="isBusy"
      :from-error="dateRangeError"
      :to-error="dateRangeError"
      @update:from="filters.from = $event"
      @update:to="filters.to = $event"
      @reset="resetFilters"
      @apply="applyFilters"
    />

    <section v-if="isError" class="dashboard-error" role="alert" aria-labelledby="dashboard-error-title">
      <h2 id="dashboard-error-title" class="dashboard-error__title">
        {{ currentErrorCopy.title }}
      </h2>
      <p class="dashboard-error__description">{{ currentErrorCopy.description }}</p>
      <Button variant="secondary" :disabled="isBusy" @click="loadDashboard">
        Intentar nuevamente
      </Button>
    </section>

    <p v-if="!isBusy && !isError && rowTotal !== total" role="status">
      Los totales y el historial cambiaron entre consultas. Actualiza el dashboard para volver a compararlos.
    </p>
    <PublicationTable
      v-if="!isError"
      :items="items"
      :active-status="activeStatus"
      :counts="isBusy ? {} : tabCounts"
      :loading="isBusy"
      :empty-title="totalsOnly ? 'Detalle de publicaciones no disponible' : ''"
      :empty-description="totalsOnly ? 'No se pudo recuperar el historial. Actualiza el dashboard o busca una publicación por ID.' : ''"
      @select="selectStatus"
      @track="emit('track', $event)"
    >
      <template #emptyAction>
        <Button v-if="totalsOnly" variant="secondary" @click="emit('track', null)">Abrir publicaciones</Button>
      </template>
    </PublicationTable>
    <nav v-if="!isError && counts.items && (offset > 0 || rowTotal > (counts.limit ?? pageSize))"
      class="dashboard-pagination" aria-label="Paginación de publicaciones"
    >
      <Button variant="secondary" :disabled="isBusy || offset === 0"
        @click="changePage(Math.max(0, offset - (counts.limit ?? pageSize)))"
      >Anterior</Button>
      <span aria-live="polite">{{ items.length ? offset + 1 : 0 }}–{{ offset + items.length }} de {{ rowTotal }}</span>
      <Button variant="secondary" :disabled="isBusy || offset + (counts.limit ?? pageSize) >= rowTotal"
        @click="changePage(offset + (counts.limit ?? pageSize))"
      >Siguiente</Button>
    </nav>
  </div>
</template>

<style scoped>

.dashboard-pagination {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.dashboard-workspace {
  grid-template-columns: minmax(0, 1fr);
  display: grid;
  gap: var(--space-4);
}

.dashboard-error {
  background: var(--color-status-danger-soft);
  border: var(--border-width-default) solid var(--color-status-danger-solid);
  border-radius: var(--radius-lg);
  padding: var(--space-6);
}

.dashboard-error__title {
  color: var(--color-status-danger-text);
  font-size: var(--font-size-heading-3);
  line-height: var(--line-height-heading-3);
  margin: 0;
}

.dashboard-error__description {
  color: var(--color-text-primary);
  margin: var(--space-2) 0 var(--space-4);
}
</style>
