<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  FileVideo2,
  History,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Plus,
  Upload,
  X,
} from '@lucide/vue'
import { ApiError } from '../../../shared/api/http'
import ScheduleCard from '../../publications/components/ScheduleCard.vue'
import {
  getContentHistory,
  getMetadataVersion,
  updateMetadata,
  uploadThumbnail,
  type ContentMetadata,
  type MetadataPayload,
  type VideoStatus,
  type VideoVisibility,
} from '../api/content.api'
import { formatDateTime, videoStatusLabel, visibilityLabel } from '../utils/format'

const props = defineProps<{
  initialContentId: string | null
}>()

const emit = defineEmits<{
  back: []
  upload: []
  trackPublication: [publishId: string]
}>()

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_THUMBNAIL_SIZE_BYTES = 2 * 1024 * 1024

const contentId = ref('')
const videoStatus = ref<VideoStatus | null>(null)
const title = ref('')
const description = ref('')
const tags = ref<string[]>([])
const tagDraft = ref('')
const visibility = ref<VideoVisibility>('public')
const history = ref<ContentMetadata[]>([])
const expandedVersions = ref<Record<number, boolean>>({})
const currentVersion = ref<number | null>(null)
const savedMetadata = ref<MetadataPayload | null>(null)
const loading = ref(false)
const saving = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const tagError = ref('')

const thumbnailInput = ref<HTMLInputElement | null>(null)
const thumbnailPreviewUrl = ref<string | null>(null)
const uploadedThumbnailUrl = ref<string | null>(null)
const uploadingThumbnail = ref(false)
const thumbnailError = ref('')
const thumbnailSuccess = ref('')

const loadedContentId = ref<string | null>(null)
const fileInputId = 'content-id'
let activeController: AbortController | null = null

const matchesLoaded = computed(() => Boolean(loadedContentId.value) && contentId.value.trim() === loadedContentId.value)
const busy = computed(() => loading.value || saving.value || uploadingThumbnail.value)
const latestVersion = computed(() => history.value[0]?.version ?? null)
const isPublished = computed(() => videoStatus.value === 'publicado')
const isHistoricalVersion = computed(
  () => currentVersion.value !== null && latestVersion.value !== null && currentVersion.value !== latestVersion.value,
)
const editable = computed(() => matchesLoaded.value && !busy.value && !isHistoricalVersion.value)
const titleValid = computed(() => title.value.trim().length > 0 && title.value.length <= 100)
const descriptionValid = computed(() => description.value.length <= 5000)
const hasMetadataChanges = computed(() => {
  const saved = savedMetadata.value
  if (!saved) return true

  const descripcionActual = description.value.trim() ? description.value : ''
  const descripcionGuardada = saved.description.trim() ? saved.description : ''

  return (
    title.value.trim() !== saved.title.trim() ||
    descripcionActual !== descripcionGuardada ||
    visibility.value !== saved.visibility ||
    tags.value.length !== saved.tags.length ||
    tags.value.some((tag, index) => tag !== saved.tags[index])
  )
})
const scheduleBlockedReason = computed(() => {
  if (loading.value) return 'Cargando el contenido…'
  if (!matchesLoaded.value) return 'Carga el contenido antes de programarlo.'
  if (saving.value) return 'Guardando los cambios…'
  if (isHistoricalVersion.value) return 'Vuelve a la versión actual para programar.'
  if (latestVersion.value === null) return 'Guarda los metadatos antes de programar: YouTube los necesita para publicar.'
  return null
})
const canSave = computed(
  () => editable.value && titleValid.value && descriptionValid.value && hasMetadataChanges.value,
)
const canUploadThumbnail = computed(
  () =>
    matchesLoaded.value &&
    !busy.value &&
    !isPublished.value,
)

function revokePreviewUrl(): void {
  if (thumbnailPreviewUrl.value && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(thumbnailPreviewUrl.value)
  }
  thumbnailPreviewUrl.value = null
}

function resetThumbnailState(): void {
  revokePreviewUrl()
  uploadedThumbnailUrl.value = null
  thumbnailError.value = ''
  thumbnailSuccess.value = ''
  if (thumbnailInput.value) {
    thumbnailInput.value.value = ''
  }
}

function fill(metadata: ContentMetadata | null): void {
  tagDraft.value = ''
  tagError.value = ''
  title.value = metadata?.title ?? ''
  description.value = metadata?.description ?? ''
  tags.value = [...(metadata?.tags ?? [])]
  visibility.value = metadata?.visibility ?? 'private'
  currentVersion.value = metadata?.version ?? null
  savedMetadata.value = metadata
    ? {
        title: metadata.title,
        description: metadata.description ?? '',
        tags: [...(metadata.tags ?? [])],
        visibility: metadata.visibility,
      }
    : null
}

function toggleExpandedVersion(version: number): void {
  expandedVersions.value = {
    ...expandedVersions.value,
    [version]: !expandedVersions.value[version],
  }
}

async function loadContent(id = contentId.value): Promise<void> {
  if (uploadingThumbnail.value || (saving.value && id !== loadedContentId.value)) return
  const normalizedId = id.trim()
  if (!normalizedId) {
    errorMessage.value = 'Introduce el ID real del contenido para consultar sus metadatos.'
    return
  }
  if (!UUID_PATTERN.test(normalizedId)) {
    errorMessage.value = 'El ID del contenido debe tener formato UUID válido.'
    return
  }

  activeController?.abort()
  const controller = new AbortController()
  activeController = controller

  if (loadedContentId.value !== normalizedId) {
    resetThumbnailState()
  }

  contentId.value = normalizedId
  loadedContentId.value = null
  loading.value = true
  errorMessage.value = ''
  successMessage.value = ''
  currentVersion.value = null
  expandedVersions.value = {}

  try {
    const result = await getContentHistory(normalizedId, controller.signal)
    if (controller.signal.aborted) return
    if (result.contentId?.toLowerCase() !== normalizedId.toLowerCase()) {
      throw new Error('El contenido recibido no coincide con el solicitado.')
    }
    videoStatus.value = result.status
    history.value = result.history
    loadedContentId.value = normalizedId
    fill(result.currentMetadata)
    if (!result.currentMetadata) {
      successMessage.value = 'El video existe, pero todavía no tiene metadatos. Completa el formulario para crear la primera versión.'
    }
  } catch (error) {
    if (controller.signal.aborted) return
    videoStatus.value = null
    history.value = []
    fill(null)
    if (error instanceof ApiError && (error.status === 404 || error.code === 'CONTENT_NOT_FOUND')) {
      errorMessage.value = 'No se encontró ningún contenido con ese ID.'
    } else {
      errorMessage.value = error instanceof Error ? error.message : 'No se pudieron cargar los metadatos ni el historial.'
    }
  } finally {
    if (activeController === controller) {
      loading.value = false
    }
  }
}

async function openVersion(version: number): Promise<void> {
  if (busy.value || !matchesLoaded.value) return
  loading.value = true
  errorMessage.value = ''
  try {
    const result = await getMetadataVersion(contentId.value.trim(), version)
    fill(result.metadata)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'No se pudo cargar esa versión.'
  } finally {
    loading.value = false
  }
}

async function saveMetadata(): Promise<void> {
  const id = loadedContentId.value
  if (!canSave.value || !id) return
  saving.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    await updateMetadata(id, {
      title: title.value.trim(),
      description: description.value,
      tags: [...tags.value],
      visibility: visibility.value,
    })
    await loadContent(id)
    if (loadedContentId.value === id) successMessage.value = 'Metadatos guardados como una nueva versión.'
  } catch (error) {
    errorMessage.value =
      error instanceof ApiError && error.status === 401
        ? 'La API requiere una sesión válida para guardar metadatos.'
        : error instanceof Error
          ? error.message
          : 'No se pudieron guardar los metadatos.'
  } finally {
    saving.value = false
  }
}

function isAllowedThumbnailType(file: File): boolean {
  if (file.type === 'image/jpeg' || file.type === 'image/png') return true
  const ext = file.name.toLowerCase().split('.').pop()
  return ext === 'jpg' || ext === 'jpeg' || ext === 'png'
}

async function handleThumbnailChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0]
  if (!selected) return

  thumbnailError.value = ''
  thumbnailSuccess.value = ''

  if (!canUploadThumbnail.value) {
    input.value = ''
    return
  }

  if (!isAllowedThumbnailType(selected)) {
    thumbnailError.value = 'Solo se permiten imágenes en formato JPG o PNG.'
    input.value = ''
    return
  }

  if (selected.size <= 0 || selected.size > MAX_THUMBNAIL_SIZE_BYTES) {
    thumbnailError.value = selected.size > MAX_THUMBNAIL_SIZE_BYTES
      ? 'La imagen supera el máximo permitido de 2 MB.'
      : 'El archivo de imagen está vacío.'
    input.value = ''
    return
  }

  uploadingThumbnail.value = true
  try {
    const result = await uploadThumbnail(contentId.value.trim(), selected)
    revokePreviewUrl()
    if (typeof URL.createObjectURL === 'function') {
      thumbnailPreviewUrl.value = URL.createObjectURL(selected)
    }
    uploadedThumbnailUrl.value = result.thumbnailUrl
    thumbnailSuccess.value = 'Miniatura asociada al video correctamente.'
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 409) {
        thumbnailError.value = 'El video ya está publicado: su miniatura no se puede cambiar.'
      } else if (error.status === 413) {
        thumbnailError.value = 'La imagen supera el tamaño máximo permitido por el backend (2 MB).'
      } else if (error.status === 415) {
        thumbnailError.value = 'Formato no soportado. Sube una imagen JPG o PNG.'
      } else if (error.status === 401) {
        thumbnailError.value = 'La API requiere una sesión válida para subir la miniatura.'
      } else {
        thumbnailError.value = error.message
      }
    } else {
      thumbnailError.value = error instanceof Error ? error.message : 'No se pudo subir la miniatura.'
    }
  } finally {
    uploadingThumbnail.value = false
    input.value = ''
  }
}

function addTag(): void {
  const value = tagDraft.value.trim()
  tagError.value = ''
  if (!value) return
  if (value.length > 50) {
    tagError.value = 'Cada etiqueta admite hasta 50 caracteres.'
    return
  }
  if (tags.value.includes(value)) {
    tagError.value = 'Esa etiqueta ya está en la lista.'
    return
  }
  if (tags.value.length >= 15) {
    tagError.value = 'El backend admite hasta 15 etiquetas.'
    return
  }
  tags.value.push(value)
  tagDraft.value = ''
}

function removeTag(value: string): void {
  tags.value = tags.value.filter((tag) => tag !== value)
}

function handleTagKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' || event.key === ',') {
    event.preventDefault()
    addTag()
  }
}

watch(
  () => props.initialContentId,
  (nextId) => {
    resetThumbnailState()
    loadedContentId.value = null
    if (nextId) {
      contentId.value = nextId
      void loadContent(nextId)
    } else {
      contentId.value = ''
      videoStatus.value = null
      history.value = []
      expandedVersions.value = {}
      fill(null)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  activeController?.abort()
  revokePreviewUrl()
})
</script>

<template>
  <div class="editor-screen">
    <nav class="breadcrumbs" aria-label="Ruta de navegación">
      <button type="button" @click="emit('back')">Catálogo</button>
      <span>/</span>
      <span>{{ title || 'Contenido' }}</span>
      <span>/</span>
      <strong>Editar</strong>
    </nav>

    <header class="screen-title">
      <div class="title-with-status">
        <div class="title-row">
          <h1>Editar y preparar publicación</h1>
          <span
            v-if="videoStatus"
            class="editorial-status-badge"
            :class="`status-${videoStatus}`"
          >
            <span class="status-dot" aria-hidden="true"></span>
            Estado: {{ videoStatusLabel(videoStatus) }}
          </span>
          <span v-if="latestVersion" class="active-version-pill">
            Versión activa: v{{ currentVersion ?? latestVersion }}
          </span>
        </div>
        <p>Prepara los detalles del video, personaliza su portada y revisa el historial de cambios.</p>
      </div>
      <button class="button button-secondary" type="button" @click="emit('upload')">
        <Upload :size="17" /> Subir video
      </button>
    </header>

    <form class="content-id-bar" @submit.prevent="loadContent()">
      <label :for="fileInputId">ID del contenido</label>
      <input
        :id="fileInputId"
        v-model="contentId"
        autocomplete="off"
        placeholder="Pega aquí el contentId UUID"
        :disabled="busy"
      />
      <button class="button button-secondary" type="submit" :disabled="busy || !contentId.trim()">
        {{ loading ? 'Cargando…' : 'Cargar contenido' }}
      </button>
    </form>

    <p v-if="loadedContentId && !matchesLoaded" role="status">
      Carga el nuevo ID para editarlo. Los datos visibles pertenecen al video anterior.
    </p>
    <div v-if="errorMessage" class="notice notice-error" role="alert">
      <AlertCircle :size="18" />
      <span class="notice-copy">{{ errorMessage }}</span>
      <button v-if="contentId.trim()" class="text-button" type="button" @click="loadContent()">
        Reintentar
      </button>
    </div>

    <div v-if="successMessage" class="notice notice-success" role="status">
      <Check :size="18" />
      <span>{{ successMessage }}</span>
    </div>

    <div class="editor-grid">
      <div class="editor-main">
        <form class="form-card" @submit.prevent="saveMetadata">
          <section class="form-section">
            <div class="field-heading">
              <label for="video-title">Título</label>
              <span>{{ title.length }} / 100 caracteres</span>
            </div>
            <input
              id="video-title"
              v-model="title"
              maxlength="100"
              required
              :disabled="!editable"
              placeholder="Escribe un título"
            />
            <p v-if="!titleValid && title" class="field-error">
              El título es obligatorio y admite hasta 100 caracteres.
            </p>
          </section>

          <section class="form-section">
            <div class="field-heading">
              <label for="video-description">Descripción</label>
              <span>{{ description.length }} / 5.000 caracteres</span>
            </div>
            <textarea
              id="video-description"
              v-model="description"
              maxlength="5000"
              rows="5"
              :disabled="!editable"
              placeholder="Describe el contenido del video"
            />
            <p v-if="!descriptionValid" class="field-error">
              La descripción supera el máximo permitido.
            </p>
          </section>

          <section class="form-section">
            <label for="tag-entry">Etiquetas</label>
            <div class="tag-field">
              <span v-for="tag in tags" :key="tag" class="tag-chip">
                {{ tag }}
                <button
                  type="button"
                  :aria-label="`Quitar etiqueta ${tag}`"
                  :disabled="!editable"
                  @click="removeTag(tag)"
                >
                  <X :size="13" />
                </button>
              </span>
              <input
                id="tag-entry"
                v-model="tagDraft"
                maxlength="50"
                :disabled="!editable || tags.length >= 15"
                placeholder="Añadir etiqueta"
                @keydown="handleTagKeydown"
              />
              <button
                class="add-tag"
                type="button"
                :disabled="!editable"
                @click="addTag"
              >
                <Plus :size="14" /> Añadir
              </button>
            </div>
            <p class="field-help">Hasta 15 etiquetas, máximo 50 caracteres cada una.</p>
            <p v-if="tagError" class="field-error">{{ tagError }}</p>
          </section>

          <fieldset class="form-section visibility-fieldset" :disabled="!editable">
            <legend>Visibilidad</legend>
            <div class="visibility-options">
              <label
                v-for="option in [
                  { id: 'public', name: 'Público', hint: 'Cualquiera puede verlo.' },
                  { id: 'unlisted', name: 'No listado', hint: 'Solo quien tenga el enlace.' },
                  { id: 'private', name: 'Privado', hint: 'Solo tú y quienes invites.' },
                ]"
                :key="option.id"
                class="visibility-option"
                :class="{ selected: visibility === option.id }"
              >
                <input v-model="visibility" type="radio" name="visibility" :value="option.id" />
                <span>
                  <strong>{{ option.name }}</strong>
                  <small>{{ option.hint }}</small>
                </span>
              </label>
            </div>
          </fieldset>

          <footer class="form-footer">
            <div>
              <span v-if="latestVersion">Versión vigente: v{{ latestVersion }}</span>
              <span v-else>Guardar crea una nueva versión de metadatos.</span>
              <small>Guardar cambios actualiza el estado a Listo si estaba en Borrador.</small>
              <small v-if="savedMetadata && !hasMetadataChanges">No hay cambios para guardar.</small>
            </div>
            <button class="button button-primary" type="submit" :disabled="!canSave">
              {{ saving ? 'Guardando…' : 'Guardar cambios' }}
            </button>
          </footer>
        </form>

        <section class="history-card" aria-labelledby="history-title">
          <header class="history-header">
            <div class="history-heading-copy">
              <h2 id="history-title">
                <History :size="18" />
                Historial de ediciones
                <span v-if="history.length">· {{ history.length }} {{ history.length === 1 ? 'versión' : 'versiones' }}</span>
              </h2>
              <span
                v-if="videoStatus"
                class="editorial-status-badge compact"
                :class="`status-${videoStatus}`"
              >
                {{ videoStatusLabel(videoStatus) }}
              </span>
            </div>
            <button
              v-if="isHistoricalVersion"
              class="text-button"
              type="button"
              @click="loadContent()"
            >
              Volver a la versión actual
            </button>
          </header>

          <div v-if="loading" class="history-loading" role="status">
            <Loader2 :size="18" class="spinning" aria-hidden="true" />
            <span>Cargando historial de versiones…</span>
          </div>

          <div v-else-if="!history.length" class="history-empty">
            El historial aparecerá cuando cargues un contenido con versiones registradas.
          </div>

          <ol v-else class="history-timeline">
            <li
              v-for="entry in history"
              :key="entry.id"
              class="timeline-item"
              :class="{
                'timeline-latest': entry.version === latestVersion,
                'timeline-current': currentVersion === entry.version,
              }"
            >
              <div class="timeline-marker" aria-hidden="true"></div>

              <div class="timeline-content">
                <div class="timeline-summary">
                  <div class="timeline-meta">
                    <div class="timeline-badges">
                      <strong>Versión {{ entry.version }}</strong>
                      <span v-if="entry.version === latestVersion" class="badge-latest">Actual</span>
                      <span v-if="currentVersion === entry.version" class="badge-active">En editor</span>
                    </div>
                    <time :datetime="entry.createdAt">{{ formatDateTime(entry.createdAt) }}</time>
                  </div>

                  <p class="timeline-title">{{ entry.title }}</p>

                  <div class="timeline-actions">
                    <button
                      type="button"
                      class="timeline-toggle"
                      :aria-expanded="Boolean(expandedVersions[entry.version])"
                      :aria-controls="`version-detail-${entry.version}`"
                      @click="toggleExpandedVersion(entry.version)"
                    >
                      <ChevronUp v-if="expandedVersions[entry.version]" :size="15" />
                      <ChevronDown v-else :size="15" />
                      <span>{{ expandedVersions[entry.version] ? 'Ocultar detalle' : 'Inspeccionar versión' }}</span>
                    </button>

                    <button
                      class="text-button"
                      type="button"
                      :disabled="busy || !matchesLoaded || currentVersion === entry.version"
                      @click="openVersion(entry.version)"
                    >
                      Cargar en editor
                    </button>
                  </div>
                </div>

                <div
                  v-if="expandedVersions[entry.version]"
                  :id="`version-detail-${entry.version}`"
                  class="version-snapshot"
                >
                  <dl class="snapshot-grid">
                    <div>
                      <dt>Título</dt>
                      <dd>{{ entry.title }}</dd>
                    </div>
                    <div>
                      <dt>Visibilidad</dt>
                      <dd>{{ visibilityLabel(entry.visibility) }}</dd>
                    </div>
                    <div class="snapshot-full">
                      <dt>Descripción</dt>
                      <dd>{{ entry.description?.trim() || 'Sin descripción registrada en esta versión.' }}</dd>
                    </div>
                    <div class="snapshot-full">
                      <dt>Etiquetas</dt>
                      <dd>
                        <div v-if="entry.tags?.length" class="snapshot-tags">
                          <span v-for="tag in entry.tags" :key="tag" class="tag-chip readonly">{{ tag }}</span>
                        </div>
                        <span v-else class="snapshot-empty">Sin etiquetas</span>
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </li>
          </ol>
        </section>
      </div>

      <aside class="editor-aside">
        <section class="thumbnail-card" aria-labelledby="thumbnail-heading">
          <div class="file-heading">
            <span class="file-icon"><FileVideo2 :size="22" /></span>
            <div>
              <strong id="thumbnail-heading">Miniatura del video</strong>
              <small v-if="contentId">ID: {{ contentId }}</small>
              <small v-else>Se habilita al cargar un contenido</small>
            </div>
          </div>

          <div class="thumbnail-preview-box">
            <img
              v-if="thumbnailPreviewUrl"
              :src="thumbnailPreviewUrl"
              alt="Vista previa de la miniatura seleccionada"
            />
            <div v-else class="thumbnail-default-state">
              <ImageIcon :size="26" aria-hidden="true" />
              <strong>Miniatura por defecto</strong>
              <span>Si no subes una imagen, el video conserva la portada estándar.</span>
            </div>
          </div>

          <p v-if="uploadedThumbnailUrl" class="thumbnail-storage-ref">
            Recurso asociado: <code>{{ uploadedThumbnailUrl }}</code>
          </p>

          <div v-if="thumbnailError" class="inline-alert inline-alert-error" role="alert">
            <AlertCircle :size="15" />
            <span>{{ thumbnailError }}</span>
          </div>

          <div v-if="thumbnailSuccess" class="inline-alert inline-alert-success" role="status">
            <Check :size="15" />
            <span>{{ thumbnailSuccess }}</span>
          </div>

          <label
            class="button button-secondary thumbnail-picker"
            :class="{ disabled: !canUploadThumbnail }"
            for="thumbnail-file"
          >
            <Loader2 v-if="uploadingThumbnail" :size="16" class="spinning" />
            <ImagePlus v-else :size="16" />
            <span>
              {{
                uploadingThumbnail
                  ? 'Subiendo miniatura…'
                  : uploadedThumbnailUrl
                    ? 'Reemplazar miniatura'
                    : 'Subir miniatura (JPG/PNG)'
              }}
            </span>
          </label>
          <input
            id="thumbnail-file"
            ref="thumbnailInput"
            class="visually-hidden"
            type="file"
            accept="image/jpeg,image/png,.jpg,.jpeg,.png"
            :disabled="!canUploadThumbnail"
            @change="handleThumbnailChange"
          />

          <p v-if="isPublished" class="thumbnail-hint warning">
            El video ya está publicado: su miniatura no se puede cambiar.
          </p>
          <p v-else class="thumbnail-hint">
            Formatos admitidos: JPG o PNG · Tamaño máximo: 2 MB.
          </p>
        </section>

        <ScheduleCard
          :content-id="matchesLoaded ? loadedContentId : null"
          :blocked-reason="scheduleBlockedReason"
          @track="emit('trackPublication', $event)"
        />
      </aside>
    </div>
  </div>
</template>

<style scoped>
.editor-screen { display: grid; gap: 14px; }
.breadcrumbs { display: flex; align-items: center; gap: 9px; color: var(--color-text-secondary); font-size: var(--font-size-small); }
.breadcrumbs button, .text-button { border: 0; padding: 0; background: transparent; color: var(--color-action-primary); cursor: pointer; }
.text-button:disabled { opacity: 0.45; cursor: not-allowed; }
.breadcrumbs strong { color: var(--color-text-primary); font-weight: var(--font-weight-medium); }
.screen-title { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
.title-with-status { display: grid; gap: 5px; }
.title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.screen-title h1 { font-size: var(--font-size-heading-1); margin: 0; }
.screen-title p { margin: 0; color: var(--color-text-secondary); }

.editorial-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: var(--radius-full);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-semibold);
}
.editorial-status-badge.compact { padding: 3px 9px; }
.status-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.status-borrador { color: var(--color-text-secondary); background: var(--color-background-sunken); }
.status-listo { color: var(--color-status-info-text); background: var(--color-status-info-soft); }
.status-programado { color: var(--color-status-warning-text); background: var(--color-status-warning-soft); }
.status-publicado { color: var(--color-status-success-text); background: var(--color-status-success-soft); }

.active-version-pill {
  padding: 4px 10px;
  border-radius: var(--radius-full);
  background: var(--color-action-primary-soft);
  color: var(--color-action-primary);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-semibold);
}

.button { display: inline-flex; justify-content: center; align-items: center; gap: 8px; padding: 10px 15px; border-radius: var(--radius-md); border: 1px solid transparent; font-weight: var(--font-weight-semibold); cursor: pointer; }
.button-primary { background: var(--color-action-primary); color: white; }
.button-primary:disabled { opacity: .55; cursor: not-allowed; }
.button-secondary { color: var(--color-text-primary); background: var(--color-background-surface); border-color: var(--color-border-default); }

.notice { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-radius: var(--radius-md); font-size: var(--font-size-small); }
.notice svg { flex: 0 0 auto; }
.notice-copy { flex: 1; }
.notice-success { color: var(--color-status-success-text); background: var(--color-status-success-soft); }
.notice-error { color: var(--color-status-danger-text); background: var(--color-status-danger-soft); }

.content-id-bar { display: flex; align-items: center; gap: 10px; padding: 12px; border: 1px solid var(--color-border-default); background: var(--color-background-surface); border-radius: var(--radius-md); }
.content-id-bar label { color: var(--color-text-secondary); font-size: var(--font-size-small); }
.content-id-bar input { flex: 1; min-width: 120px; border: 1px solid var(--color-border-default); border-radius: var(--radius-sm); padding: 9px 10px; font-family: var(--font-family-mono); }

.editor-grid { display: grid; grid-template-columns: minmax(0,1.55fr) minmax(290px,.9fr); align-items: start; gap: 16px; }
.editor-main, .editor-aside { display: grid; gap: 14px; min-width: 0; }
.form-card, .history-card, .thumbnail-card, .schedule-card { background: var(--color-background-surface); border: 1px solid var(--color-border-default); border-radius: var(--radius-lg); overflow: hidden; }
.form-section { display: grid; gap: 8px; padding: 17px 19px; border-bottom: 1px solid var(--color-border-default); }
.form-section label, .visibility-fieldset legend { font-weight: var(--font-weight-medium); }
.field-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.field-heading span, .field-help { color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.form-section input:not([type=radio]), .form-section textarea { border: 1px solid var(--color-border-default); border-radius: var(--radius-md); padding: 10px 11px; width: 100%; background: var(--color-background-surface); }
.form-section textarea { resize: vertical; line-height: 1.5; }
.field-help, .field-error { margin: 0; }
.field-error { color: var(--color-status-danger-text); font-size: var(--font-size-caption); }

.tag-field { min-height: 44px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); padding: 5px 8px; }
.tag-field input:not([type=radio]) { flex: 1 1 120px; width: auto; min-width: 80px; padding: 5px; border: 0; outline: 0; }
.tag-chip { display: inline-flex; align-items: center; gap: 4px; padding: 4px 7px; border-radius: var(--radius-sm); background: var(--color-action-primary-soft); color: var(--color-action-primary); font-size: var(--font-size-caption); }
.tag-chip button { display: grid; place-items: center; border: 0; padding: 0; background: transparent; color: inherit; cursor: pointer; }
.add-tag { display: inline-flex; align-items: center; gap: 4px; border: 0; padding: 5px; background: transparent; color: var(--color-action-primary); cursor: pointer; }

.visibility-fieldset { border: 0; margin: 0; }
.visibility-fieldset legend { padding: 0; }
.visibility-options { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 8px; }
.visibility-option { display: flex; align-items: flex-start; gap: 8px; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); padding: 11px 9px; cursor: pointer; }
.visibility-option.selected { border-color: var(--color-action-primary); background: var(--color-action-primary-soft); }
.visibility-option input { margin: 3px 0 0; accent-color: var(--color-action-primary); }
.visibility-option span { display: grid; gap: 5px; }
.visibility-option strong { font-weight: var(--font-weight-medium); }
.visibility-option small { color: var(--color-text-secondary); font-size: var(--font-size-caption); line-height: 1.4; }

.form-footer { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 19px; }
.form-footer div { display: grid; gap: 4px; color: var(--color-text-secondary); font-size: var(--font-size-small); }
.form-footer small { font-size: var(--font-size-caption); }

.history-card { padding: 16px 19px; }
.history-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.history-heading-copy { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.history-card h2 { display: flex; align-items: center; gap: 8px; font-size: var(--font-size-heading-3); margin: 0; }
.history-card h2 span { color: var(--color-text-secondary); font-weight: var(--font-weight-regular); }

.history-loading {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 20px 0 6px;
  color: var(--color-text-secondary);
  font-size: var(--font-size-small);
}

.spinning { animation: spin 900ms linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.history-empty { padding: 22px 0 5px; color: var(--color-text-secondary); font-size: var(--font-size-small); }

.history-timeline {
  list-style: none;
  margin: 14px 0 0;
  padding: 0;
  display: grid;
  gap: 10px;
}

.timeline-item {
  position: relative;
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr);
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background: var(--color-background-surface);
}
.timeline-item.timeline-latest { border-color: var(--color-action-primary); }
.timeline-item.timeline-current { background: var(--color-action-primary-soft); }

.timeline-marker {
  width: 10px;
  height: 10px;
  margin-top: 5px;
  border-radius: 50%;
  background: var(--color-border-strong);
}
.timeline-latest .timeline-marker { background: var(--color-action-primary); }

.timeline-content { display: grid; gap: 10px; min-width: 0; }
.timeline-summary { display: grid; gap: 6px; }
.timeline-meta { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
.timeline-badges { display: inline-flex; align-items: center; gap: 6px; }
.timeline-badges strong { font-size: var(--font-size-small); }

.badge-latest, .badge-active {
  padding: 2px 8px;
  border-radius: var(--radius-full);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-semibold);
}
.badge-latest { color: var(--color-status-success-text); background: var(--color-status-success-soft); }
.badge-active { color: var(--color-action-primary); background: var(--color-background-surface); border: 1px solid var(--color-action-primary); }

.timeline-meta time { color: var(--color-text-secondary); font-size: var(--font-size-caption); font-variant-numeric: tabular-nums; }
.timeline-title { margin: 0; color: var(--color-text-primary); font-size: var(--font-size-small); }
.timeline-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 4px; }

.timeline-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 9px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-sm);
  background: var(--color-background-surface);
  color: var(--color-text-primary);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
}

.version-snapshot {
  padding: 12px;
  border-radius: var(--radius-sm);
  background: var(--color-background-surface);
  border: 1px solid var(--color-border-default);
}
.snapshot-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; margin: 0; }
.snapshot-full { grid-column: 1 / -1; }
.snapshot-grid dt { color: var(--color-text-secondary); font-size: var(--font-size-caption); margin-bottom: 3px; }
.snapshot-grid dd { margin: 0; color: var(--color-text-primary); font-size: var(--font-size-small); white-space: pre-wrap; overflow-wrap: anywhere; }
.snapshot-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.snapshot-empty { color: var(--color-text-secondary); font-size: var(--font-size-caption); }

.thumbnail-card { display: grid; gap: 12px; padding: 16px; }
.file-heading { display: flex; align-items: center; gap: 11px; }
.file-icon { display: grid; place-items: center; width: 42px; height: 42px; border-radius: var(--radius-md); color: var(--color-action-primary); background: var(--color-action-primary-soft); }
.file-heading div { display: grid; gap: 4px; min-width: 0; }
.file-heading strong { overflow-wrap: anywhere; }
.file-heading small { color: var(--color-text-secondary); font-size: var(--font-size-caption); }

.thumbnail-preview-box {
  aspect-ratio: 16 / 9;
  width: 100%;
  border-radius: var(--radius-md);
  border: 1px dashed var(--color-border-strong);
  background: var(--color-background-sunken);
  overflow: hidden;
  display: grid;
  place-items: center;
}
.thumbnail-preview-box img { display: block; width: 100%; height: 100%; object-fit: cover; }

.thumbnail-default-state {
  display: grid;
  justify-items: center;
  gap: 5px;
  padding: 14px;
  text-align: center;
  color: var(--color-text-secondary);
}
.thumbnail-default-state strong { color: var(--color-text-primary); font-size: var(--font-size-small); }
.thumbnail-default-state span { font-size: var(--font-size-caption); line-height: 1.4; }

.thumbnail-storage-ref { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-caption); overflow-wrap: anywhere; }
.thumbnail-storage-ref code { font-family: var(--font-family-mono); }

.inline-alert { display: flex; align-items: flex-start; gap: 7px; padding: 9px 10px; border-radius: var(--radius-sm); font-size: var(--font-size-caption); line-height: 1.4; }
.inline-alert svg { flex: 0 0 auto; margin-top: 1px; }
.inline-alert-error { color: var(--color-status-danger-text); background: var(--color-status-danger-soft); }
.inline-alert-success { color: var(--color-status-success-text); background: var(--color-status-success-soft); }

.thumbnail-picker { width: 100%; border-color: var(--color-border-strong); }
.thumbnail-picker.disabled { opacity: 0.55; cursor: not-allowed; pointer-events: none; }
.thumbnail-hint { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-caption); line-height: 1.4; }
.thumbnail-hint.warning { color: var(--color-status-warning-text); }

.visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }

.schedule-card { padding: 17px; }
.schedule-card header { display: flex; align-items: center; gap: 9px; color: var(--color-action-primary); }
.schedule-card h2 { color: var(--color-text-primary); font-size: var(--font-size-heading-3); margin: 0; }
.not-ready { display: inline-flex; align-items: center; gap: 6px; margin: 13px 0 9px; color: var(--color-status-warning-text); background: var(--color-status-warning-soft); border-radius: var(--radius-full); padding: 5px 9px; font-size: var(--font-size-caption); }
.not-ready span { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.schedule-card p, .schedule-card > small { color: var(--color-text-secondary); font-size: var(--font-size-small); line-height: 1.5; }
.schedule-card label { display: block; margin-top: 10px; font-size: var(--font-size-small); }
.schedule-card input { display: block; width: 100%; margin-top: 5px; padding: 9px; border: 1px solid var(--color-border-default); border-radius: var(--radius-sm); background: var(--color-background-canvas); }
.schedule-warning { display: flex; gap: 7px; margin: 12px 0; padding: 9px; color: var(--color-status-warning-text); background: var(--color-status-warning-soft); border-radius: var(--radius-sm); font-size: var(--font-size-caption); }
.schedule-action { width: 100%; margin-bottom: 8px; }
.schedule-card > small { display: block; text-align: center; font-size: var(--font-size-caption); }

@media (max-width: 900px) {
  .editor-grid { grid-template-columns: minmax(0,1fr); }
  .editor-aside { grid-template-columns: repeat(2,minmax(0,1fr)); }
}

@media (max-width: 640px) {
  .screen-title, .content-id-bar { align-items: stretch; flex-direction: column; }
  .screen-title { align-items: flex-start; }
  .editor-aside, .snapshot-grid, .visibility-options { grid-template-columns: 1fr; }
  .form-footer { align-items: stretch; flex-direction: column; }
  .form-footer .button { width: 100%; }
  .content-id-bar input { width: 100%; }
  .tag-field input:not([type=radio]) { flex-basis: 100%; }
  .screen-title .button { align-self: flex-start; }
}
</style>
