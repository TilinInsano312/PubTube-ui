<script setup lang="ts">
import NotificationBell from '../notifications/NotificationBell.vue'
import { notificationsKey, useNotifications } from '../notifications/useNotifications'
import { computed, onMounted, provide, ref } from 'vue'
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

const dashboard = ref<InstanceType<typeof DashboardView> | null>(null)
const sections = {
  studio: {
    id: 'content',
    title: 'PubTube Studio',
    description: 'Consola editorial de automatización y orquestación de video',
  },
  module4: {
    id: 'dashboard',
    title: 'Dashboard editorial',
    description: 'Visualiza los conteos de publicaciones y el estado disponible de tu operación editorial.',
  },
  activity: { id: 'activity', title: 'Actividad', description: '' },
}
const section = computed(() => sections[moduleView.value])

function navigate(id: string): void {
  if (id === 'dashboard') moduleView.value = 'module4'
  if (id === 'content') {
    if (moduleView.value === 'studio') showLibrary()
    else moduleView.value = 'studio'
  }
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
      <IconButton
        v-if="moduleView === 'studio'"
        :icon="RefreshCw"
        label="Actualizar biblioteca"
        :disabled="screen !== 'library'"
        @click="libraryKey++"
      />
      <NotificationBell />
      <Button v-if="moduleView === 'studio'" @click="startUpload">
        <span class="action-label"><Plus :size="17" /> Nuevo video</span>
      </Button>
      <SessionMenu />
    </template>

    <section v-show="moduleView === 'studio'" class="studio-content" :aria-label="pageLabel">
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
    </section>
    <KeepAlive>
      <DashboardView v-if="moduleView === 'module4'" ref="dashboard" />
    </KeepAlive>
    <div v-if="activityVisited" v-show="moduleView === 'activity'">
      <slot name="activity" />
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
