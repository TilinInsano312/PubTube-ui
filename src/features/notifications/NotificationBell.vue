<script setup lang="ts">
import { inject, ref, watch } from 'vue'
import { Bell, X } from '@lucide/vue'
import { Button, IconButton } from '../../shared/ui'
import { notificationsKey } from './useNotifications'

const { items, unread, status, notice, stopped, retry } = inject(notificationsKey)!
const open = ref(false)
const trigger = ref<InstanceType<typeof IconButton>>()
watch(status, value => { if (!value) open.value = false })
function close() {
  open.value = false
  trigger.value?.focus()
}
</script>

<template>
  <div class="notifications" @keydown.esc="close" @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node) && (open = false)">
    <IconButton ref="trigger" :icon="Bell" :disabled="!status" :expanded="open"
      :label="'Notificaciones, ' + unread + ' sin leer'" @click="open = !open; notice = ''" />
    <span v-if="unread" class="count" aria-hidden="true">{{ unread }}</span>
    <div aria-live="polite"><span v-if="notice && !open" class="notice">{{ notice }}</span></div>
    <section v-if="open" aria-label="Notificaciones" tabindex="0">
      <header>
        <strong>Notificaciones</strong>
        <IconButton :icon="X" label="Cerrar notificaciones" size="small" @click="close" />
      </header>
      <p role="status">{{ status }}</p>
      <Button v-if="stopped" @click="retry">Reintentar</Button>
      <p v-if="!items.length && status === 'Conectado'">Sin notificaciones</p>
      <article v-for="item in items" :key="item.id">
        <strong>{{ item.subject }}</strong>
        <p>{{ item.body }}</p>
        <small>{{ item.read ? 'Leída' : 'Sin leer' }} · {{ new Date(item.created_at).toLocaleString() }}</small>
      </article>
    </section>
  </div>
</template>

<style scoped>
.notifications { position: relative; }
.count {
  position: absolute; top: 0; right: 0; pointer-events: none;
  background: var(--color-action-primary); color: var(--color-text-inverse);
  border-radius: var(--radius-md); padding: 0 var(--space-1); font-size: .75rem;
}
section, .notice {
  position: absolute; top: 100%; right: 0; z-index: 20;
  width: min(21rem, 85vw); max-height: 60vh; overflow: auto;
  background: var(--color-surface); color: var(--color-text-primary);
  padding: var(--space-4); box-shadow: var(--shadow-lg); border-radius: var(--radius-md);
  overflow-wrap: anywhere; white-space: normal;
}
.notice { pointer-events: none; }
header { display: flex; align-items: center; justify-content: space-between; }
article { border-top: 1px solid var(--color-border-default); padding-block: var(--space-3); }
@media (max-width: 640px) {
  section, .notice { position: fixed; inset: 5rem 5vw auto; width: auto; }
}
</style>
