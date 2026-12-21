<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onMounted, ref } from 'vue'
import { AlertCircle, ChevronLeft, ChevronRight, Film, LayoutGrid, List, PencilLine, RefreshCw, Upload } from '@lucide/vue'
import { getContentCatalog, type CatalogVideoItem, type VideoStatus } from '../api/content.api'
import VideoCard from './VideoCard.vue'

const emit = defineEmits<{
  openContent: [contentId: string]
  editById: []
  upload: []
}>()

type StatusFilter = 'all' | VideoStatus

const statusTabs: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'borrador', label: 'Borrador' },
  { id: 'listo', label: 'Listo' },
  { id: 'programado', label: 'Programado' },
  { id: 'publicado', label: 'Publicado' },
]

const pageSizeOptions = [6, 10, 20, 50] as const

const compact = ref(false)
const activeStatus = ref<StatusFilter>('all')
const currentPage = ref(1)
const pageSize = ref<number>(10)
const items = ref<CatalogVideoItem[]>([])
const totalItems = ref(0)
const totalPages = ref(0)
const loading = ref(true)
const errorMessage = ref('')
let activeController: AbortController | null = null

const effectiveTotalPages = computed(() => Math.max(1, totalPages.value))
const rangeStart = computed(() => (items.value.length ? (currentPage.value - 1) * pageSize.value + 1 : 0))
const rangeEnd = computed(() => Math.min(currentPage.value * pageSize.value, totalItems.value))

async function fetchCatalog(): Promise<void> {
  activeController?.abort()
  const controller = new AbortController()
  activeController = controller

  loading.value = true
  errorMessage.value = ''

  try {
    const response = await getContentCatalog(
      {
        status: activeStatus.value === 'all' ? undefined : activeStatus.value,
        page: currentPage.value,
        size: pageSize.value,
      },
      controller.signal,
    )
    if (controller.signal.aborted) return
    if (!Array.isArray(response?.items)) throw new Error('No se recibió el catálogo. Comprueba la conexión con el servidor.')
    if (currentPage.value > Math.max(1, response.totalPages)) {
      currentPage.value = Math.max(1, response.totalPages)
      return fetchCatalog()
    }
    items.value = response.items
    totalItems.value = response.totalItems
    totalPages.value = response.totalPages
    currentPage.value = response.currentPage
  } catch (error) {
    if (controller.signal.aborted) return
    items.value = []
    totalItems.value = 0
    totalPages.value = 0
    errorMessage.value = error instanceof Error ? error.message : 'No se pudo cargar el catálogo de videos.'
  } finally {
    if (activeController === controller) {
      loading.value = false
    }
  }
}

function selectStatus(nextStatus: StatusFilter): void {
  if (activeStatus.value === nextStatus && !errorMessage.value) return
  activeStatus.value = nextStatus
  currentPage.value = 1
  void fetchCatalog()
}

function changePageSize(event: Event): void {
  const nextSize = Number((event.target as HTMLSelectElement).value)
  if (!Number.isFinite(nextSize) || nextSize < 1 || nextSize > 100) return
  pageSize.value = nextSize
  currentPage.value = 1
  void fetchCatalog()
}

function goToPage(nextPage: number): void {
  if (nextPage < 1 || nextPage > effectiveTotalPages.value || nextPage === currentPage.value) return
  currentPage.value = nextPage
  void fetchCatalog()
}

let firstActivation = true
onActivated(() => {
  if (!firstActivation) void fetchCatalog()
  firstActivation = false
})

onMounted(() => {
  void fetchCatalog()
})

onBeforeUnmount(() => {
  activeController?.abort()
})
</script>

<template>
  <div class="library-screen">
    <section class="catalog-header-card" aria-labelledby="library-title">
      <div class="catalog-heading-row">
        <div>
          <h1 id="library-title">Biblioteca de videos</h1>
          <p>
            <template v-if="loading">Cargando videos…</template>
            <template v-else-if="!errorMessage">{{ totalItems }} {{ totalItems === 1 ? 'video encontrado' : 'videos encontrados' }}</template>
          </p>
        </div>

        <div class="catalog-actions">
          <button class="text-link" type="button" @click="emit('editById')"><PencilLine :size="16" aria-hidden="true" /> Editar por ID</button>
          <button
            class="icon-button"
            type="button"
            aria-label="Recargar catálogo"
            :disabled="loading"
            @click="fetchCatalog"
          >
            <RefreshCw :size="17" :class="{ spinning: loading }" />
          </button>
        </div>
      </div>

      <div class="catalog-toolbar">
        <div class="status-tabs" role="tablist" aria-label="Filtrar videos por estado">
          <button
            v-for="tab in statusTabs"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="activeStatus === tab.id"
            :class="{ active: activeStatus === tab.id }"
            @click="selectStatus(tab.id)"
          >
            {{ tab.label }}
            <span v-if="activeStatus === tab.id && !loading && !errorMessage" class="tab-count">{{ totalItems }}</span>
          </button>
        </div>
        <div class="view-options" role="group" aria-label="Vista de la biblioteca">
          <button class="icon-button" aria-label="Cuadrícula" title="Cuadrícula" :aria-pressed="!compact" @click="compact = false"><LayoutGrid :size="17" /></button>
          <button class="icon-button" aria-label="Lista" title="Lista" :aria-pressed="compact" @click="compact = true"><List :size="18" /></button>
        </div>
      </div>
    </section>

    <div v-if="errorMessage" class="error-banner" role="alert">
      <AlertCircle :size="19" aria-hidden="true" />
      <div class="error-copy">
        <strong>Error al cargar el catálogo</strong>
        <p>{{ errorMessage }}</p>
      </div>
      <button class="button button-secondary" type="button" @click="fetchCatalog">Reintentar</button>
    </div>

    <section
      v-if="loading"
      class="video-grid"
      aria-busy="true"
      aria-label="Cargando catálogo de videos"
    >
      <span class="visually-hidden" role="status">Cargando catálogo de videos…</span>
      <article v-for="slot in 6" :key="slot" class="skeleton-card" aria-hidden="true">
        <div class="skeleton-thumb"></div>
        <div class="skeleton-body">
          <div class="skeleton-line skeleton-title"></div>
          <div class="skeleton-line skeleton-subtitle"></div>
          <div class="skeleton-line skeleton-meta"></div>
        </div>
      </article>
    </section>

    <section v-else-if="items.length" :class="compact ? 'video-list' : 'video-grid'" aria-label="Videos del catálogo">
      <VideoCard
        v-for="item in items"
        :key="item.id"
        :item="item"
        :compact="compact"
        @select="emit('openContent', $event)"
      />
    </section>

    <section v-else-if="!errorMessage" class="empty-state" role="status">
      <span class="empty-icon" aria-hidden="true"><Film :size="26" /></span>
      <h2>{{ activeStatus === 'all' ? 'Tu catálogo aún está vacío' : 'No hay videos en este estado' }}</h2>
      <p>
        {{
          activeStatus === 'all'
            ? 'Sube tu primer video MP4 o MOV para iniciar su edición y seguimiento.'
            : 'Prueba cambiando de pestaña o sube un nuevo video al catálogo.'
        }}
      </p>
      <div class="empty-actions">
        <button
          v-if="activeStatus !== 'all'"
          class="button button-secondary"
          type="button"
          @click="selectStatus('all')"
        >
          Ver todos los videos
        </button>
        <button class="button button-primary" type="button" @click="emit('upload')">
          <Upload :size="16" /> Subir video
        </button>
      </div>
    </section>

    <footer v-if="items.length && !loading" class="pagination-card">
      <div class="pagination-summary">
        <span>Mostrando {{ rangeStart }}–{{ rangeEnd }} de {{ totalItems }} videos</span>
        <label class="page-size-control">
          <span>Por página</span>
          <select
            :value="pageSize"
            aria-label="Registros por página"
            :disabled="loading"
            @change="changePageSize"
          >
            <option v-for="option in pageSizeOptions" :key="option" :value="option">
              {{ option }}
            </option>
          </select>
        </label>
      </div>

      <nav class="pagination-controls" aria-label="Paginación del catálogo">
        <button
          type="button"
          class="page-nav-button"
          aria-label="Página anterior"
          :disabled="loading || currentPage <= 1"
          @click="goToPage(currentPage - 1)"
        >
          <ChevronLeft :size="16" />
          <span>Anterior</span>
        </button>

        <span class="page-indicator" aria-current="page">
          Página {{ currentPage }} de {{ effectiveTotalPages }}
        </span>

        <button
          type="button"
          class="page-nav-button"
          aria-label="Página siguiente"
          :disabled="loading || currentPage >= effectiveTotalPages || totalPages === 0"
          @click="goToPage(currentPage + 1)"
        >
          <span>Siguiente</span>
          <ChevronRight :size="16" />
        </button>
      </nav>
    </footer>
  </div>
</template>

<style scoped>
.library-screen {
  display: grid;
  gap: 16px;
}

.pagination-card,
.empty-state {
  background: var(--color-background-surface);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
}

.catalog-header-card {
  display: grid;
  gap: var(--space-4);
}

.catalog-toolbar, .view-options, .video-list {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.catalog-toolbar {
  flex-wrap: wrap;
  justify-content: space-between;
  border-bottom: 1px solid var(--color-border-default);
  padding-bottom: var(--space-3);
}

.video-list {
  flex-direction: column;
  align-items: stretch;
}

.icon-button[aria-pressed="true"], .status-tabs button.active {
  color: var(--color-action-primary-content);
  background: var(--color-action-primary);
  border-color: var(--color-action-primary);
}

.icon-button:hover:not(:disabled), .status-tabs button:hover:not(.active) {
  background: var(--color-action-primary-soft-strong);
  color: var(--color-action-primary-active);
}

.catalog-heading-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.catalog-heading-row h1 {
  margin: 0 0 4px;
  font-size: var(--font-size-heading-1);
}

.catalog-heading-row p {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-small);
}

.catalog-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.text-link {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background: var(--color-background-surface);
  color: var(--color-action-primary);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
}

.icon-button {
  display: inline-grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.icon-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.spinning {
  animation: spin 900ms linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.status-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.status-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  border-radius: var(--radius-md);
  padding: 8px 12px;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-size-small);
  cursor: pointer;
}

.tab-count {
  color: var(--color-action-primary);
  padding: 1px 7px;
  border-radius: var(--radius-full);
  background: var(--color-background-surface);
  font-size: var(--font-size-caption);
}

.error-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  color: var(--color-status-danger-text);
  background: var(--color-status-danger-soft);
}

.error-copy {
  flex: 1;
  min-width: 0;
}

.error-copy strong {
  display: block;
  margin-bottom: 2px;
}

.error-copy p {
  margin: 0;
  font-size: var(--font-size-small);
}

.video-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr));
  gap: 16px;
}

.skeleton-card {
  background: var(--color-background-surface);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.skeleton-thumb {
  aspect-ratio: 16 / 9;
  background: var(--color-background-sunken);
  animation: pulse 1.4s ease-in-out infinite;
}

.skeleton-body {
  display: grid;
  gap: 10px;
  padding: 16px;
}

.skeleton-line {
  height: 12px;
  border-radius: var(--radius-sm);
  background: var(--color-background-sunken);
  animation: pulse 1.4s ease-in-out infinite;
}

.skeleton-title {
  width: 78%;
  height: 16px;
}

.skeleton-subtitle {
  width: 48%;
}

.skeleton-meta {
  width: 90%;
  margin-top: 6px;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}

.empty-state {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 46px 20px;
  text-align: center;
}

.empty-icon {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: var(--radius-full);
  color: var(--color-action-primary);
  background: var(--color-action-primary-soft);
}

.empty-state h2 {
  margin: 0;
  font-size: var(--font-size-heading-3);
}

.empty-state p {
  margin: 0;
  max-width: 440px;
  color: var(--color-text-secondary);
  font-size: var(--font-size-small);
}

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 6px;
}

.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  padding: 9px 14px;
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
}

.button-primary {
  background: var(--color-action-primary);
  color: var(--color-action-primary-content);
}

.button-primary:hover {
  background: var(--color-action-primary-hover);
}

.button-secondary {
  background: var(--color-background-surface);
  color: var(--color-text-primary);
  border-color: var(--color-border-strong);
}

.pagination-card {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding: 12px 18px;
  font-size: var(--font-size-small);
  color: var(--color-text-secondary);
}

.pagination-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.page-size-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.page-size-control select {
  padding: 6px 10px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-sm);
  background: var(--color-background-surface);
  color: var(--color-text-primary);
}

.pagination-controls {
  flex-wrap: wrap;
  display: flex;
  align-items: center;
  gap: 10px;
}

.page-nav-button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 12px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background: var(--color-background-surface);
  color: var(--color-text-primary);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
}

.page-nav-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.page-indicator {
  color: var(--color-text-primary);
  font-weight: var(--font-weight-medium);
  font-variant-numeric: tabular-nums;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 640px) {
  .catalog-heading-row { flex-wrap: wrap; gap: var(--space-3); }
  .catalog-heading-row h1 { line-height: var(--line-height-heading-1); }
  .catalog-actions { width: 100%; justify-content: space-between; }
  .status-tabs { gap: var(--space-1); }
  .status-tabs button { padding-inline: var(--space-2); }
  .pagination-card {
    flex-direction: column;
    align-items: flex-start;
  }

  .error-banner {
    flex-direction: column;
    align-items: flex-start;
  }
}
@media (prefers-reduced-motion: reduce) {
  .spinning, .skeleton-thumb, .skeleton-line { animation: none; }
}
</style>