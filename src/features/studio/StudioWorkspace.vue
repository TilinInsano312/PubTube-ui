<script setup lang="ts">
import NotificationBell from '../notifications/NotificationBell.vue'
import { notificationsKey, useNotifications } from '../notifications/useNotifications'
import { computed, onMounted, provide, ref, watch } from 'vue'
import { Plus, RefreshCw } from '@lucide/vue'
import { Button, IconButton } from '../../shared/ui'
import AppShell from '../../layouts/AppShell.vue'
import DashboardView from '../dashboard/DashboardView.vue'
import PublicationsScreen from '../publications/components/PublicationsScreen.vue'
import SessionMenu from '../session/components/SessionMenu.vue'
import { useSession } from '../session/useSession'
import LibraryScreen from './components/LibraryScreen.vue'
import MetadataEditorScreen from './components/MetadataEditorScreen.vue'
import UploadScreen from './components/UploadScreen.vue'
import { uploadVideo } from './api/content.api'

type ModuleView = 'publications' | 'studio' | 'module4' | 'activity'
type Screen = 'library' | 'editor' | 'upload'
const screen = ref<Screen>('library')
const moduleView = ref<ModuleView>('module4')
const libraryVisited = ref(false)
const contentId = ref<string | null>(null)
const publishId = ref<string | null>(null)
const historyQuery = ref<{ reference: string }>()
const publicationsVisited = ref(false)

watch([moduleView, screen], () => {
  if (moduleView.value !== 'publications') publishId.value = null
  document.documentElement.scrollTop = 0
  document.querySelector<HTMLElement>('.app-shell__content')?.focus({ preventScroll: true })
}, { flush: 'post' })

const pageLabel = computed(() => ({ library: 'Biblioteca', editor: 'Editar metadatos', upload: 'Subir video' })[screen.value])

const { restoreSession } = useSession()
provide(notificationsKey, useNotifications())
onMounted(() => { void restoreSession() })

function showPublications(id: string | null = null): void {
  publishId.value = id
  publicationsVisited.value = true
  moduleView.value = 'publications'
}

function showActivity(reference?: string): void {
  if (reference) historyQuery.value = { reference }
  moduleView.value = 'activity'
}

const dashboard = ref<InstanceType<typeof DashboardView> | null>(null)
const sections = {
  publications: { id: 'publications', title: 'PubTube Studio', description: '' },
  studio: {
    id: 'content',
    title: 'PubTube Studio',
    description: '',
  },
  module4: {
    id: 'dashboard',
    title: 'Dashboard editorial',
    description: 'Filtra por fecha y estado para consultar tus publicaciones.',
  },
  activity: { id: 'activity', title: 'Actividad', description: '' },
}
const section = computed(() => sections[moduleView.value])

function navigate(id: string): void {
  if (id === 'dashboard') moduleView.value = 'module4'
  if (id === 'content') {
    libraryVisited.value = true
    if (moduleView.value === 'studio') showLibrary()
    else moduleView.value = 'studio'
  }
  if (id === 'publications') showPublications()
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
  <AppShell
    :title="section.title"
    :description="section.description"
    :active-navigation-id="section.id"
    @navigation-select="navigate"
  >
    <template #actions>
      <IconButton
        v-if="moduleView === 'module4'"
        :icon="RefreshCw"
        label="Actualizar dashboard"
        :loading="dashboard?.isBusy"
        @click="dashboard?.loadDashboard()"
      />
      <NotificationBell />
      <Button v-if="moduleView === 'studio'" @click="startUpload">
        <span class="action-label"><Plus :size="17" /> Nuevo video</span>
      </Button>
      <SessionMenu />
    </template>

    <section v-if="libraryVisited" v-show="moduleView === 'studio'" class="studio-content" :aria-label="pageLabel">
      <KeepAlive>
        <LibraryScreen
          v-if="screen === 'library'"
          @open-content="openContent"
          @edit-by-id="openContent(null)"
          @upload="startUpload"
        />
      </KeepAlive>
      <MetadataEditorScreen
        v-if="screen === 'editor'"
        :initial-content-id="contentId"
        @back="showLibrary"
        @upload="startUpload"
        @track-publication="showPublications"
      />
      <UploadScreen v-else-if="screen === 'upload'" :upload-file="uploadVideo" @back="showLibrary" @open-content="openContent" />
    </section>
    <PublicationsScreen
      v-if="publicationsVisited"
      v-show="moduleView === 'publications'"
      :initial-publish-id="publishId"
      @history="showActivity"
    />
    <KeepAlive>
      <DashboardView v-if="moduleView === 'module4'" ref="dashboard" @track="showPublications" />
    </KeepAlive>
    <div v-show="moduleView === 'activity'">
      <slot name="activity" :query="historyQuery" :active="moduleView === 'activity'" />
    </div>
  </AppShell>
</template>

<style scoped>
.action-label {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  white-space: nowrap;
}
</style>
