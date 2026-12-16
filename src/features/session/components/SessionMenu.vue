<script setup lang="ts">
import { computed } from 'vue'
import { LogIn, LogOut } from '@lucide/vue'
import { useSession } from '../useSession'

/**
 * Cuenta en la barra superior del Studio. El login y el registro son
 * pantallas completas (/login y /register); al cerrar sesión, App.vue
 * vuelve al login.
 */
const { session, signOut, openSessionDialog } = useSession()

const initials = computed(() => {
  const name = session.account?.displayName.trim() ?? ''
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?'
})
</script>

<template>
  <div class="session-menu">
    <span v-if="session.status === 'restoring' || session.status === 'unknown'" class="session-pending" role="status">Comprobando sesión…</span>
    <template v-else-if="session.status === 'authenticated' && session.account">
      <span class="session-account" :title="session.account.email">
        <span class="session-avatar" aria-hidden="true">{{ initials }}</span>
        <span class="session-name">{{ session.account.displayName }}</span>
      </span>
      <button class="session-button" type="button" aria-label="Cerrar sesión" title="Cerrar sesión" @click="signOut"><LogOut :size="17" /></button>
    </template>
    <button v-else class="session-button session-button--primary" type="button" @click="openSessionDialog('login')"><LogIn :size="17" /> Iniciar sesión</button>
  </div>
</template>

<style scoped>
.session-menu { display: inline-flex; align-items: center; gap: 8px; }
.session-pending { color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.session-account { display: inline-flex; align-items: center; gap: 8px; max-width: 220px; }
.session-avatar { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border-radius: 50%; color: var(--color-action-primary); background: var(--color-action-primary-soft); font-size: var(--font-size-caption); font-weight: var(--font-weight-bold); }
.session-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--font-size-small); font-weight: var(--font-weight-medium); }
.session-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 36px; padding: 8px 12px; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-background-surface); color: var(--color-text-primary); font-weight: var(--font-weight-semibold); cursor: pointer; }
.session-button:hover { background: var(--color-background-sunken); }
.session-button--primary { border-color: transparent; background: var(--color-action-primary); color: var(--color-action-primary-content); }
.session-button--primary:hover { background: var(--color-action-primary-hover); }
@media (max-width: 680px) { .session-name { display: none; } }
</style>
