<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { AlertCircle, ExternalLink, History, LogIn, RefreshCw, Search, X } from '@lucide/vue'
import { Button } from '../../../shared/ui'
import { correlationUuid } from '../../timeline/api/activity-history'
import StatusBadge from '../../../shared/ui/StatusBadge.vue'
import { useSession } from '../../session/useSession'
import { isRetrying, stateInfo, type ScheduleResponse } from '../publications.types'
import { useRecentPublications } from '../recentPublications'
import { formatInZone } from '../time'
import { usePublicationStatus } from '../usePublicationStatus'
import ModuleHealthBar from './ModuleHealthBar.vue'
import PublicationTimeline from './PublicationTimeline.vue'
import ScheduleCard from './ScheduleCard.vue'

const emit = defineEmits<{ history: [reference: string] }>()
const props = defineProps<{ initialPublishId?: string | null }>()

const { session, openSessionDialog } = useSession()
const accountId = computed(() => session.account?.id ?? null)
const isAuthenticated = computed(() => session.status === 'authenticated')
const recent = useRecentPublications(accountId)
const recentItems = recent.list

const { status, loading, errorMessage, lastUpdated, polling, track, refresh, retry, clear } = usePublicationStatus()
const searchId = ref('')
const selectedId = ref<string | null>(null)
/** Modo del publicador según la salud del módulo. Con `mock` el id de YouTube es simulado. */
const publisherMode = ref<string | null>(null)

const info = computed(() => (status.value ? stateInfo(status.value.state) : null))
const selectedRecent = computed(() => recentItems.value.find((item) => item.publishId === selectedId.value) ?? null)
const youtubeId = computed(() => status.value?.youtubeVideoId ?? null)
const updatedLabel = computed(() =>
  lastUpdated.value ? new Intl.DateTimeFormat('es-ES', { timeStyle: 'medium', hourCycle: 'h23' }).format(lastUpdated.value) : '',
)

function select(publishId: string): void {
  const id = publishId.trim()
  if (!id || !isAuthenticated.value) return
  selectedId.value = id
  void track(id)
}

function search(): void {
  select(searchId.value)
}

function onScheduled(publication: ScheduleResponse): void {
  select(publication.publishId)
}

function close(): void {
  selectedId.value = null
  clear()
}

watch(
  () => [props.initialPublishId, isAuthenticated.value] as const,
  ([id, authenticated]) => {
    if (id && authenticated && id !== selectedId.value) select(id)
    if (!authenticated) close()
  },
  { immediate: true },
)
</script>

<template>
  <div class="publications-screen">
    <header class="screen-title">
      <div>
        <h1>Publicaciones</h1>
        <p>Programa videos, revisa los intentos y consulta su historial.</p>
      </div>
    </header>

    <ModuleHealthBar @loaded="publisherMode = $event?.publisherMode ?? null" />

    <section v-if="!isAuthenticated" class="empty-card">
      <LogIn :size="26" />
      <h2>Inicia sesión para ver tus publicaciones</h2>
      <p>Cada cuenta ve solo las publicaciones que programó.</p>
      <button class="button-primary" type="button" @click="openSessionDialog('login')">Iniciar sesión</button>
    </section>

    <div v-else class="publications-grid">
      <aside class="publications-aside">
        <form class="panel search-panel" @submit.prevent="search">
          <label for="publish-id-search">Buscar por ID de publicación</label>
          <div class="search-row">
            <input id="publish-id-search" v-model="searchId" autocomplete="off" placeholder="Pega el ID de publicación" />
            <button class="icon-button" type="submit" aria-label="Buscar publicación" :disabled="!searchId.trim()"><Search :size="17" /></button>
          </div>
        </form>

        <section class="panel">
          <h2><History :size="17" /> Recientes en este navegador</h2>
          <p v-if="!recentItems.length" class="muted">Las publicaciones que programes aparecerán aquí.</p>
          <ul v-else class="recent-list">
            <li v-for="item in recentItems" :key="item.publishId">
              <button type="button" :class="{ active: item.publishId === selectedId }" @click="select(item.publishId)">
                <strong>{{ item.contentId }}</strong>
                <small>{{ formatInZone(item.scheduleAt, item.timezone) }}</small>
              </button>
            </li>
          </ul>
        </section>

        <ScheduleCard :content-id="null" editable-content-id @scheduled="onScheduled" @track="select" />
      </aside>

      <section class="panel detail-panel" :class="{ 'has-selection': selectedId }" aria-live="polite">
        <template v-if="!selectedId">
          <div class="detail-empty">
            <h2>Selecciona una publicación</h2>
            <p class="muted">Elige una de la lista, busca su ID o programa una nueva para seguir su estado.</p>
          </div>
        </template>

        <template v-else>
          <header class="detail-header">
            <div>
              <span class="detail-label">Publicación</span>
              <code class="publish-id">{{ selectedId }}</code>
            </div>
            <div class="detail-actions">
              <StatusBadge v-if="info" :tone="info.tone" :label="info.label" />
              <button class="icon-button" type="button" aria-label="Actualizar estado" :disabled="loading" @click="refresh"><RefreshCw :size="16" /></button>
              <button class="icon-button" type="button" aria-label="Cerrar detalle" @click="close"><X :size="16" /></button>
            </div>
          </header>

          <div v-if="errorMessage" class="notice notice-error" role="alert"><AlertCircle :size="17" /><span>{{ errorMessage }}</span></div>
          <p v-else-if="loading && !status" class="muted" role="status">Consultando el estado…</p>

          <template v-if="status && info">
            <p class="state-description">
              {{ publisherMode === 'mock' && status.state === 'published' ? 'Simulación completada. El video no se envió a YouTube.' : info.description }}
            </p>
            <PublicationTimeline :status="status" />

            <div v-if="isRetrying(status)" class="notice notice-warning" role="status">
              <AlertCircle :size="17" />
              <span>Falló el intento {{ status.attempts }} y hay un reintento programado.<template v-if="status.lastError"> Motivo: {{ status.lastError }}</template></span>
            </div>

            <dl class="detail-data">
              <div v-if="selectedRecent"><dt>Contenido</dt><dd><code>{{ selectedRecent.contentId }}</code></dd></div>
              <div><dt>Programada para</dt><dd>{{ formatInZone(status.scheduleAt, status.timezone) }}</dd></div>
              <div><dt>Intentos</dt><dd>{{ status.attempts }}</dd></div>
              <div v-if="status.lastError && !isRetrying(status)"><dt>Último error</dt><dd class="error-text">{{ status.lastError }}</dd></div>
              <div v-if="youtubeId"><dt>ID del video</dt><dd>
                <a v-if="publisherMode === 'youtube'" :href="`https://studio.youtube.com/video/${encodeURIComponent(youtubeId)}/edit`" target="_blank" rel="noopener noreferrer">{{ youtubeId }} <ExternalLink :size="13" /></a>
                <template v-else><code>{{ youtubeId }}</code> <small class="muted">{{ publisherMode === 'mock' ? '(simulado)' : '' }}</small></template>
              </dd></div>
              <div><dt>Referencia de seguimiento</dt><dd><code>{{ status.correlationId }}</code></dd></div>
            </dl>

            <div class="publication-actions">
              <Button v-if="status.state === 'failed'" :disabled="loading" @click="retry">
                Reintentar publicación ahora
              </Button>
              <Button v-if="correlationUuid.test(status.correlationId)" variant="secondary" @click="emit('history', status.correlationId)">
                Ver actividad
              </Button>
            </div>
            <p class="poll-note">
              <template v-if="polling">Actualización automática activa · </template>
              <template v-else>Estado final, sin actualización automática · </template>
              última consulta {{ updatedLabel }}
            </p>
          </template>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
.publications-screen { display: grid; gap: 14px; }
.screen-title h1 { margin: 0 0 5px; font-size: var(--font-size-heading-1); }
.screen-title p { margin: 0; color: var(--color-text-secondary); }
.panel { padding: 16px; border: 1px solid var(--color-border-default); border-radius: var(--radius-lg); background: var(--color-background-surface); }
.panel h2 { display: flex; align-items: center; gap: 8px; margin: 0 0 10px; font-size: var(--font-size-heading-3); }
.muted { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-small); }
.empty-card { display: grid; justify-items: center; gap: 8px; padding: 40px 16px; border: 1px dashed var(--color-border-strong); border-radius: var(--radius-lg); background: var(--color-background-surface); color: var(--color-action-primary); text-align: center; }
.empty-card h2 { margin: 0; color: var(--color-text-primary); font-size: var(--font-size-heading-3); }
.empty-card p { margin: 0 0 6px; color: var(--color-text-secondary); }
.button-primary { min-height: 40px; padding: 9px 16px; border: 0; border-radius: var(--radius-md); background: var(--color-action-primary); color: var(--color-action-primary-content); font-weight: var(--font-weight-semibold); cursor: pointer; }
.publications-grid { display: grid; grid-template-columns: minmax(280px, .9fr) minmax(0, 1.6fr); align-items: start; gap: 14px; }
.publications-aside { display: grid; gap: 14px; }
.search-panel { display: grid; gap: 8px; }
.search-panel label { font-size: var(--font-size-small); font-weight: var(--font-weight-medium); }
.search-row { display: flex; gap: 8px; }
.search-row input { flex: 1; min-width: 0; min-height: 40px; padding: 8px 10px; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); }
.icon-button { display: grid; place-items: center; flex: none; width: 38px; height: 38px; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-background-surface); color: var(--color-text-secondary); cursor: pointer; }
.icon-button:disabled { opacity: .5; cursor: not-allowed; }
.recent-list { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.recent-list button { display: grid; gap: 2px; width: 100%; padding: 9px 10px; border: 1px solid transparent; border-radius: var(--radius-md); background: var(--color-background-sunken); text-align: left; cursor: pointer; }
.recent-list button.active { border-color: var(--color-action-primary); background: var(--color-action-primary-soft); }
.recent-list strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--font-size-small); }
.recent-list small { color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.detail-panel { display: grid; gap: 16px; min-height: 320px; align-content: start; }
.detail-empty { display: grid; gap: 6px; padding: 40px 8px; text-align: center; }
.detail-empty h2 { justify-content: center; margin: 0; }
.detail-header { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px; }
.detail-label { display: block; color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.publish-id { font-family: var(--font-family-mono); font-size: var(--font-size-small); word-break: break-all; }
.detail-actions { display: flex; align-items: center; gap: 8px; }
.state-description { margin: 0; color: var(--color-text-secondary); }
.notice { display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; border-radius: var(--radius-md); font-size: var(--font-size-small); }
.notice-error { color: var(--color-status-danger-text); background: var(--color-status-danger-soft); }
.notice-warning { color: var(--color-status-warning-text); background: var(--color-status-warning-soft); }
.detail-data { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 18px; margin: 0; }
.detail-data div { display: grid; gap: 3px; min-width: 0; }
.detail-data dt { color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.detail-data dd { margin: 0; overflow-wrap: anywhere; font-size: var(--font-size-small); }
.detail-data code { font-family: var(--font-family-mono); }
.detail-data a { display: inline-flex; align-items: center; gap: 4px; }
.error-text { color: var(--color-status-danger-text); }
.publication-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.poll-note { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-caption); }
@media (max-width: 900px) { .publications-grid { grid-template-columns: 1fr; } .detail-panel { min-height: 0; } .detail-panel.has-selection { order: -1; } .detail-empty { padding: 12px 4px; } }
@media (max-width: 520px) { .detail-data { grid-template-columns: 1fr; } }
</style>
