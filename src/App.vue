<script setup lang="ts">
import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from './features/session/useSession'
import { safeRedirect } from './router'

const router = useRouter()
const route = useRoute()
const { session, closeSessionDialog } = useSession()

// Si la sesión se cierra o vence dentro del Studio, se vuelve al login.
watch(
  () => session.status,
  (status) => {
    if (status === 'anonymous' && route.meta.requiresAuth) {
      void router.replace({ name: 'login', query: route.fullPath === '/' ? {} : { redirect: route.fullPath } })
    }
    if (status === 'authenticated' && route.meta.guestOnly) {
      void router.replace(safeRedirect(route.query.redirect))
    }
  },
)

// Los botones "Iniciar sesión" del Studio llevan a la pantalla de login o registro.
watch(
  () => session.dialogOpen,
  (open) => {
    if (!open) return
    const mode = session.dialogMode
    closeSessionDialog()
    void router.push({ name: mode })
  },
)
</script>

<template>
  <RouterView />
</template>
