<script setup lang="ts">
import NotificationBell from '../notifications/NotificationBell.vue'
import { notificationsKey, useNotifications } from '../notifications/useNotifications'
import { computed, onMounted, provide, ref } from 'vue'
import { Activity, CalendarClock, Grid2X2, LibraryBig, Play, Plus, RefreshCw, Settings2 } from '@lucide/vue'
import { Button, IconButton } from '../../shared/ui'
import DashboardView from '../dashboard/DashboardView.vue'
import PublicationsScreen from '../publications/components/PublicationsScreen.vue'
import SessionMenu from '../session/components/SessionMenu.vue'
import { useSession } from '../session/useSession'
import LibraryScreen from './components/LibraryScreen.vue'
import MetadataEditorScreen from './components/MetadataEditorScreen.vue'
import UploadScreen from './components/UploadScreen.vue'
import { uploadVideo } from './api/content.api'

type ModuleView = 'studio' | 'module4' | 'activity'
type Screen = 'library' | 'editor' | 'upload' | 'publications'
const screen = ref<Screen>('library')
const moduleView = ref<ModuleView>('studio')
const contentId = ref<string | null>(null)
const publishId = ref<string | null>(null)
const activityVisited = ref(false)
const libraryKey = ref(0)

const pageLabel = computed(() => ({ library: 'Biblioteca', editor: 'Editar metadatos', upload: 'Subir video', publications: 'Publicaciones' })[screen.value])

const { restoreSession } = useSession()
provide(notificationsKey, useNotifications())
onMounted(() => { void restoreSession() })

function showPublications(id: string | null = null): void {
  publishId.value = id
  screen.value = 'publications'
}

function showActivity(): void {
  activityVisited.value = true
  moduleView.value = 'activity'
}

function navigateDashboard(id: string): void {
  if (id === 'content') showLibrary()
  if (id === 'activity') showActivity()
}

function showLibrary(): void {
  moduleView.value = 'studio'
  screen.value = 'library'
  contentId.value = null
}

function openContent(id: string | null): void {
  contentId.value = id
  screen.value = 'editor'
}

function startUpload(): void {
  contentId.value = null
  screen.value = 'upload'
}

</script>

<template>
  <div class="studio-root">
    <div v-show="moduleView === 'studio'">
      <aside class="navigation-rail" aria-label="Navegación principal">
        <button class="brand-mark" type="button" aria-label="PubTube Studio, inicio" @click="showLibrary"><Play :size="18" fill="currentColor" /></button>
        <nav class="rail-navigation" aria-label="Módulos">
          <button type="button" class="rail-link" aria-label="Biblioteca" :class="{ active: moduleView === 'studio' && screen === 'library' }" :aria-current="moduleView === 'studio' && screen === 'library' ? 'page' : undefined" @click="showLibrary"><LibraryBig :size="20" /><span>Biblioteca</span></button>
          <button type="button" class="rail-link" aria-label="Panel Módulo 4" :class="{ active: moduleView === 'module4' }" :aria-current="moduleView === 'module4' ? 'page' : undefined" @click="moduleView = 'module4'"><Grid2X2 :size="20" /><span>Panel Módulo 4</span></button>
          <button type="button" class="rail-link unavailable" aria-label="Programación no disponible" disabled title="La programación aún no tiene endpoint HTTP"><CalendarClock :size="20" /><span>Programación</span></button>
          <button type="button" class="rail-link" aria-label="Actividad" :class="{ active: moduleView === 'activity' }" :aria-current="moduleView === 'activity' ? 'page' : undefined" @click="showActivity"><Activity :size="20" /><span>Actividad</span></button>
        </nav>
        <div class="rail-bottom"><button type="button" class="rail-link unavailable" aria-label="Ajustes no disponibles" disabled title="Ajustes no disponibles"><Settings2 :size="20" /><span>Ajustes</span></button><span class="module-avatar" role="img" aria-label="Módulo 1">M1</span></div>
      </aside>

      <div class="studio-workspace">
        <header class="studio-topbar">
          <div class="product-heading"><strong>PubTube Studio</strong><p>Consola editorial de automatización y orquestación de video</p></div>
          <div class="topbar-actions">
            <IconButton :icon="RefreshCw" label="Actualizar biblioteca" :disabled="screen !== 'library'" @click="libraryKey++" />
            <NotificationBell />
            <Button @click="startUpload"><span class="action-label"><Plus :size="17" /> Nuevo video</span></Button>
            <SessionMenu />
          </div>
        </header>
        <main class="studio-content" :aria-label="pageLabel">
          <LibraryScreen
            v-if="screen === 'library'"
            :key="libraryKey"
            @open-content="openContent"
            @edit-by-id="openContent(null)"
            @upload="startUpload"
          />
          <MetadataEditorScreen
            v-else-if="screen === 'editor'"
            :initial-content-id="contentId"
            @back="showLibrary"
            @upload="startUpload"
            @track-publication="showPublications"
          />
          <PublicationsScreen
            v-else-if="screen === 'publications'"
            :initial-publish-id="publishId"
          />
          <UploadScreen v-else :upload-file="uploadVideo" @back="showLibrary" @open-content="openContent" />
        </main>
      </div>
    </div>

    <div v-show="moduleView !== 'studio'" class="module4-view">
      <div class="module4-toolbar" :class="{ 'with-rail': moduleView === 'module4' }">
        <Button @click="moduleView = 'studio'">
          <span class="action-label"><LibraryBig :size="16" /> Volver a PubTube Studio</span>
        </Button>
      </div>
      <KeepAlive>
        <DashboardView v-if="moduleView === 'module4'" @navigation-select="navigateDashboard" />
      </KeepAlive>
      <div v-if="activityVisited" v-show="moduleView === 'activity'">
        <slot name="activity" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.studio-root { min-height: 100vh; color: var(--color-text-primary); background: var(--color-background-canvas); }.navigation-rail { position: fixed; inset: 0 auto 0 0; z-index: var(--z-navigation); width: var(--layout-navigation-rail-width); display: flex; align-items: center; flex-direction: column; gap: 18px; padding: 14px 8px; border-right: 1px solid var(--color-border-default); background: var(--color-background-surface); }.brand-mark { display: grid; place-items: center; width: 42px; height: 42px; border: 0; border-radius: var(--radius-md); color: white; background: var(--color-action-primary); cursor: pointer; }.rail-navigation,.rail-bottom { display: grid; justify-items: center; gap: 8px; width: 100%; }.rail-navigation { flex: 1; align-content: start; }.rail-bottom { align-content: end; }.rail-link { display: grid; place-items: center; gap: 4px; width: 52px; min-height: 48px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--color-text-secondary); cursor: pointer; }.rail-link span { display: none; }.rail-link.active { color: var(--color-action-primary); background: var(--color-action-primary-soft); }.rail-link.unavailable { opacity: .56; cursor: not-allowed; }.module-avatar { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; color: var(--color-action-primary); background: var(--color-action-primary-soft); font-size: var(--font-size-caption); font-weight: var(--font-weight-bold); }.studio-workspace { min-height: 100vh; margin-left: var(--layout-navigation-rail-width); }.studio-topbar { position: sticky; top: 0; z-index: var(--z-navigation); display: flex; align-items: center; justify-content: space-between; min-height: 68px; padding: 10px 24px; border-bottom: 1px solid var(--color-border-default); background: var(--color-background-surface); }.product-heading p { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-caption); }.topbar-actions { display: flex; align-items: center; gap: 10px; }.studio-content { width: min(100%, 1440px); margin: 0 auto; padding: 22px 24px 42px; }.module4-view { min-height: 100vh; }.module4-toolbar { display: flex; align-items: center; padding: var(--space-3) var(--space-6); background: var(--color-background-surface); border-bottom: 1px solid var(--color-border-default); }
@media (max-width: 680px) { .navigation-rail { inset: auto 0 0; width: 100%; height: 62px; flex-direction: row; justify-content: space-around; padding: 5px 8px; border-right: 0; border-top: 1px solid var(--color-border-default); }.brand-mark,.rail-bottom { display: none; }.rail-navigation { display: flex; justify-content: space-around; align-items: center; }.rail-link { width: 52px; min-height: 46px; }.studio-workspace { margin-left: 0; padding-bottom: 66px; }.studio-topbar { flex-wrap: wrap; gap: var(--space-2); padding: 9px 12px; min-height: 62px; }.product-heading p { max-width: 210px; }.topbar-actions { flex-wrap: wrap; gap: 5px; }.top-avatar { display: none; }.studio-content { padding: 14px 12px 28px; }.module4-toolbar { padding: 9px 12px; flex-wrap: wrap; } }
.product-heading strong { display: block; margin: 0 0 3px; font-size: var(--font-size-heading-3); }
.action-label {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

@media (min-width: 900px) {
  .module4-toolbar.with-rail {
    margin-left: var(--layout-navigation-rail-width);
  }
}
</style>
