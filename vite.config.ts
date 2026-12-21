import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'

/**
 * Proxy local. DEV_PROXY_GATEWAY reenvía toda la API y tiene prioridad.
 *
 * Con `DEV_PROXY_MODULE1` o `DEV_PROXY_MODULE3` definidas (en `.env.local`),
 * `npm run dev` reenvía las rutas de cada módulo a su backend y la UI queda
 * en el mismo origen que la API: sin CORS y con la cookie de sesión del
 * Módulo 3 funcionando. En ese modo, `VITE_API_BASE_URL` apunta al propio
 * servidor de Vite (por ejemplo `http://localhost:5173`).
 * Sin esas variables no se agrega ningún proxy. Ver docs/module3/frontend.md.
 */
function moduleProxies(env: Record<string, string>): Record<string, ProxyOptions> {
  const gateway = env.DEV_PROXY_GATEWAY?.trim()
  if (gateway) return { '/api/': { target: gateway, changeOrigin: true } }

  const proxies: Record<string, ProxyOptions> = {}
  const module1 = env.DEV_PROXY_MODULE1?.trim()
  const module3 = env.DEV_PROXY_MODULE3?.trim()

  if (module1) {
    proxies['/api/content'] = { target: module1, changeOrigin: true }
  }
  if (module3) {
    // El gateway publica la salud del M3 en /api/publish/health; el módulo, en /health.
    proxies['/api/publish/health'] = { target: module3, changeOrigin: true, rewrite: () => '/health' }
    proxies['/api/publish'] = { target: module3, changeOrigin: true }
    proxies['/api/auth'] = { target: module3, changeOrigin: true }
  }
  return proxies
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'DEV_PROXY_')
  return {
    plugins: [vue()],
    server: { proxy: moduleProxies(env) },
  }
})
