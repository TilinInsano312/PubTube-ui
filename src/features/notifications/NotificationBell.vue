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
    <div class="bell-trigger">
      <IconButton ref="trigger" :icon="Bell" :disabled="!status" :expanded="open"
        :label="'Notificaciones, ' + unread + ' sin leer'" @click="open = !open; notice = ''" />
      <span v-if="unread" class="count" aria-hidden="true">{{ unread }}</span>
    </div>
    <div aria-live="polite"><span v-if="notice && !open" class="notice">{{ notice }}</span></div>
    <section v-if="open" aria-label="Notificaciones" tabindex="0">
      <header>
        <strong>Notificaciones</strong>
        <IconButton :icon="X" label="Cerrar notificaciones" size="small" @click="close" />
      </header>
      <p role="status">{{ status }}</p>
      <Button v-if="stopped" @click="retry">Reintentar</Button>
      <p v-if="!items.length && status === 'Conectado'">Sin notificaciones</p>
      <article v-for="item in items" :key="item.id" :class="{ unread: !item.read }">
        <strong>{{ item.subject }}</strong>
        <p>{{ item.body }}</p>
        <small>{{ item.read ? 'Leída' : 'Sin leer' }} · {{ new Date(item.created_at).toLocaleString() }}</small>
      </article>
    </section>
  </div>
</template>

<style scoped>
.notifications, .bell-trigger { position: relative; }
.count {
  position: absolute;
  top: -2px;
  right: -2px;
  pointer-events: none;
  min-width: 18px;
  line-height: 18px;
  text-align: center;
  background: var(--color-action-primary);
  color: var(--color-text-inverse);
  border-radius: var(--radius-full);
  padding-inline: var(--space-1);
  font-size: var(--font-size-caption);
}
section, .notice {
  position: absolute;
  top: calc(100% + var(--space-2));
  right: 0;
  z-index: var(--z-popover);
  width: min(360px, 85vw);
  max-height: min(65dvh, 540px);
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--color-background-surface);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border-default);
  box-shadow: var(--shadow-lg);
  border-radius: 12px;
  overflow-wrap: anywhere;
  white-space: normal;
}
.notice { pointer-events: none; padding: var(--space-4); }
header {
  position: sticky;
  top: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3) var(--space-4) var(--space-1);
  background: var(--color-background-surface);
  font-size: var(--font-size-heading-3);
}
p { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-small); }
section > p { padding: 0 var(--space-4) var(--space-3); }
section > button { margin: 0 var(--space-4) var(--space-3); }
article { border-top: 1px solid var(--color-border-default); padding: var(--space-4); }
article p { margin: var(--space-1) 0 var(--space-2); }
small { color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.unread strong::before {
  content: '';
  display: inline-block;
  width: var(--space-2);
  height: var(--space-2);
  margin-right: var(--space-2);
  background: var(--color-action-primary);
  border-radius: var(--radius-full);
}
@media (max-width: 640px) {
  .notifications { position: static; }
  section, .notice {
    inset: calc(100% + var(--space-1)) var(--space-3) auto;
    width: auto;
    max-height: min(65dvh, calc(100dvh - 100% - var(--space-4)));
  }
}
</style>
