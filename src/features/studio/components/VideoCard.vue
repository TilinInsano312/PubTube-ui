<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowUpRight, Calendar, Clock3, Film } from '@lucide/vue'
import type { CatalogVideoItem } from '../api/content.api'
import { formatDateTime, formatFileSize, videoStatusLabel } from '../utils/format'

const props = defineProps<{
  item: CatalogVideoItem
  compact?: boolean
}>()

const emit = defineEmits<{
  select: [contentId: string]
}>()

const imageError = ref(false)

watch(
  () => props.item.thumbnail_url,
  () => {
    imageError.value = false
  },
)

const renderableThumbnail = computed(() => {
  const url = props.item.thumbnail_url?.trim()
  if (!url || imageError.value) return null
  if (/^https?:\/\//i.test(url) || url.startsWith('/')) return url
  return null
})

const fileExtension = computed(() => {
  const ext = props.item.filename.split('.').pop()?.trim().toUpperCase()
  return ext && ext.length <= 5 ? ext : 'VIDEO'
})
</script>

<template>
  <article class="video-card" :class="{ compact }">
    <button
      type="button"
      class="card-trigger"
      :aria-label="`Abrir detalle de ${item.filename}`"
      @click="emit('select', item.id)"
    >
      <div class="thumb-frame" :class="`thumb-${item.status}`">
        <img
          v-if="renderableThumbnail"
          :src="renderableThumbnail"
          :alt="`Miniatura de ${item.filename}`"
          loading="lazy"
          @error="imageError = true"
        />
        <div v-else class="thumb-placeholder" aria-hidden="true">
          <Film :size="26" />
          <span>{{ fileExtension }}</span>
        </div>

        <span class="status-badge" :class="`status-${item.status}`">
          <span class="status-dot" aria-hidden="true"></span>
          {{ videoStatusLabel(item.status) }}
        </span>
      </div>

      <div class="card-body">
        <header class="card-header">
          <h2 :title="item.filename">{{ item.filename }}</h2>
          <span class="card-meta">{{ formatFileSize(item.size_bytes) }} · ID {{ item.id.slice(0, 8) }}</span>
        </header>

        <dl class="card-dates">
          <div>
            <dt><Calendar :size="13" aria-hidden="true" /> Creado</dt>
            <dd>{{ formatDateTime(item.created_at) }}</dd>
          </div>
          <div v-if="item.scheduled_at">
            <dt><Clock3 :size="13" aria-hidden="true" /> Programado</dt>
            <dd>{{ formatDateTime(item.scheduled_at) }}</dd>
          </div>
        </dl>

        <footer class="card-footer">
          <span>Ver historial y metadatos</span>
          <ArrowUpRight :size="15" aria-hidden="true" />
        </footer>
      </div>
    </button>
  </article>
</template>

<style scoped>
.video-card {
  background: var(--color-background-surface);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  overflow: hidden;
  transition: border-color var(--motion-duration-fast);
}

.video-card:focus-within {
  outline: var(--focus-ring-width) solid var(--color-focus);
  outline-offset: var(--focus-ring-offset);
}

.video-card:hover {
  border-color: var(--color-action-primary);
}

.card-trigger {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.thumb-frame {
  position: relative;
  aspect-ratio: 16 / 9;
  width: 100%;
  background: var(--color-background-sunken);
  border-bottom: 1px solid var(--color-border-default);
  overflow: hidden;
}

.thumb-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: 100%;
  color: var(--color-text-secondary);
}

.thumb-borrador .thumb-placeholder {
  background: var(--color-background-sunken);
}

.thumb-listo .thumb-placeholder {
  background: var(--color-status-info-soft);
  color: var(--color-status-info-text);
}

.thumb-programado .thumb-placeholder {
  background: var(--color-status-warning-soft);
  color: var(--color-status-warning-text);
}

.thumb-publicado .thumb-placeholder {
  background: var(--color-status-success-soft);
  color: var(--color-status-success-text);
}

.thumb-placeholder span {
  font-family: var(--font-family-mono);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-semibold);
}

.status-badge {
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--radius-full);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-semibold);
  background: var(--color-background-surface);
  border: 1px solid var(--color-border-default);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.status-borrador {
  color: var(--color-text-secondary);
  background: var(--color-background-sunken);
}

.status-listo {
  color: var(--color-status-info-text);
  background: var(--color-status-info-soft);
}

.status-programado {
  color: var(--color-status-warning-text);
  background: var(--color-status-warning-soft);
}

.status-publicado {
  color: var(--color-status-success-text);
  background: var(--color-status-success-soft);
}

.card-body {
  min-width: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
  padding: 15px 16px;
}

.card-header {
  min-width: 0;
  display: grid;
  gap: 4px;
}

.card-header h2 {
  margin: 0;
  font-size: var(--font-size-heading-3);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-meta {
  color: var(--color-text-secondary);
  font-family: var(--font-family-mono);
  font-size: var(--font-size-caption);
}

.card-dates {
  display: grid;
  gap: 6px;
  margin: 0;
  padding-top: 8px;
  border-top: 1px solid var(--color-border-default);
}

.card-dates div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--font-size-caption);
}

.card-dates dt {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--color-text-secondary);
}

.card-dates dd {
  margin: 0;
  color: var(--color-text-primary);
  font-variant-numeric: tabular-nums;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  padding-top: 8px;
  color: var(--color-action-primary);
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-medium);
}
@media (min-width: 641px) {
  .compact .card-trigger, .compact .card-body {
    flex-direction: row;
    align-items: center;
  }
  .compact .thumb-frame { width: 9rem; flex: none; border: 0; }
  .compact .thumb-placeholder { align-items: flex-start; padding-left: var(--space-3); }
  .compact .status-badge { top: auto; bottom: var(--space-2); right: var(--space-2); }
  .compact .card-header { flex: 1; }
  .compact .card-dates { border: 0; padding: 0; min-width: 14rem; }
  .compact .card-footer { padding: 0; margin: 0; }
  .compact .card-footer span { display: none; }
}
@media (max-width: 640px) {
  .compact .thumb-frame { aspect-ratio: auto; height: var(--space-12); }
  .compact .thumb-placeholder { flex-direction: row; justify-content: flex-start; padding-left: var(--space-4); }
  .compact .card-footer { display: none; }
  .card-dates div { flex-wrap: wrap; }
}
</style>