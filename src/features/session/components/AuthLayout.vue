<script setup lang="ts">
import { RouterLink, useRoute } from 'vue-router'
import { Play } from '@lucide/vue'
import '../auth.css'

defineProps<{ variant: 'login' | 'register' }>()

const route = useRoute()
</script>

<template>
  <div class="auth-page">
    <header class="auth-header">
      <span class="auth-brand">
        <span class="auth-logo" aria-hidden="true"><Play :size="12" fill="currentColor" /></span>
        PubTube
      </span>
      <RouterLink v-if="variant === 'login'" :to="{ name: 'register', query: route.query }" class="auth-pill">Crear cuenta</RouterLink>
      <RouterLink v-else :to="{ name: 'login', query: route.query }" class="auth-pill">Iniciar sesión</RouterLink>
    </header>

    <main class="auth-main">
      <section class="auth-card">
        <slot />
      </section>
    </main>
  </div>
</template>
