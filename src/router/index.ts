import { createRouter, createWebHashHistory } from 'vue-router'
import { useSession } from '../features/session/useSession'

declare module 'vue-router' {
  interface RouteMeta {
    /** Solo con sesión iniciada. */
    requiresAuth?: boolean
    /** Solo sin sesión: login y registro. */
    guestOnly?: boolean
  }
}

/**
 * Historial con hash (`/#/login`): la imagen de nginx sirve archivos estáticos
 * sin reenviar rutas a index.html, así que recargar en /login daría 404.
 */
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'studio', component: () => import('../features/studio/StudioPage.vue'), meta: { requiresAuth: true } },
    { path: '/login', name: 'login', component: () => import('../features/session/views/LoginView.vue'), meta: { guestOnly: true } },
    { path: '/register', name: 'register', component: () => import('../features/session/views/RegisterView.vue'), meta: { guestOnly: true } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

/** Acepta solo rutas internas para volver después del login. */
export function safeRedirect(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}

router.beforeEach(async (to) => {
  const { session, restoreSession } = useSession()
  // Al abrir la app se intenta recuperar la sesión con la cookie antes de decidir.
  await restoreSession()
  const authenticated = session.status === 'authenticated'

  if (to.meta.requiresAuth && !authenticated) {
    return { name: 'login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } }
  }
  if (to.meta.guestOnly && authenticated) {
    return safeRedirect(to.query.redirect)
  }
  return true
})

export default router
