# Frontend e integración del Módulo 3

Este documento registra qué pantallas de PubTube Studio consumen el backend
del Módulo 3 (Publicación y Programación, Equipo C, repositorio
`DPMod3-2026`) y qué queda fuera. Los contratos vienen de ese repositorio:
`docs/contratos/rest.md`, `docs/contratos/estados-publicacion.md`,
`docs/gateway-auth-usuarios.md` y ADR-0009.

## Pantallas implementadas

1. **Sesión.** La app arranca en la pantalla completa de login (`/#/login`),
   con enlace a la de registro (`/#/register`); el Studio solo se muestra con
   sesión. Al abrir la app intenta recuperar la sesión con la cookie y, si
   sigue vigente, entra directo al Studio. En la barra superior se ven el
   nombre de la cuenta y el botón para cerrar sesión, que vuelve al login.
2. **Programar publicación (editor de metadatos).** Pide fecha, hora y zona horaria IANA, con atajos de
   *En 2 min* y *En 1 hora*. Solo se habilita con sesión y con un `contentId`
   que el Módulo 1 confirmó (no con los elementos de demostración) y que ya
   tenga metadatos guardados.
3. **Publicaciones.** Entra desde el menú lateral o desde una fila del dashboard.
   En estado fallido puedes reintentar de inmediato. Usa **Ver actividad**
   para consultar los eventos de la referencia en M4.
   - Estado del Módulo 3: modo del publicador (simulado o YouTube real),
     scheduler activo y publicaciones en cola.
   - Seguimiento de una publicación: estado, línea de tiempo
     `Programada → Publicando → Publicada/Fallida`, intentos, último error,
     id del video y `correlationId`. Se actualiza sola hasta llegar a un
     estado final.
   - Buscar por `publishId`, lista de recientes de este navegador y la misma
     tarjeta de programar con el `contentId` escrito a mano.

## Contratos HTTP usados

| Operación | Ruta | Uso en la UI |
| --- | --- | --- |
| Registrar cuenta | `POST /api/auth/register` | `{ displayName, email, password }`. 409 = correo ya registrado. |
| Iniciar sesión | `POST /api/auth/login` | `{ email, password, remember }`. Devuelve el JWT y deja la cookie HttpOnly `pubtube_refresh`. |
| Cuenta actual | `GET /api/auth/me` | Nombre y rol para la barra superior. |
| Renovar sesión | `POST /api/auth/refresh` | Con la cookie y `X-CSRF-Protection: 1`. Al abrir la app y ante un 401. |
| Cerrar sesión | `POST /api/auth/logout` | Con la cookie y `X-CSRF-Protection: 1`. |
| Programar | `POST /api/publish/schedule` | `{ contentId, scheduleAt, timezone }`. Responde 202 con `publishId`. |
| Estado | `GET /api/publish/{publishId}/status` | Estado, intentos, `lastError`, `youtubeVideoId`, `correlationId`. |
| Reintento inmediato | `POST /api/publish/{publishId}/now` | Solo para fallidas. Devuelve 202 y el estado actualizado. |
| Salud del M3 | `GET /api/publish/health` | Ruta del gateway que reenvía a `GET /health` del módulo. |

Decisiones de integración:

- **Token en memoria.** El `access_token` nunca se guarda en `localStorage`
  ni en variables `VITE_*`. `shared/api/http.ts` lo agrega como
  `Authorization: Bearer` a toda petición cuando hay sesión, también a las
  del Módulo 1.
- **Un solo refresh a la vez.** Dos refresh simultáneos con la misma cookie se
  toman como robo y cierran la sesión (ADR-0009). Las llamadas que reciben 401
  comparten la misma promesa de refresh y se repiten una vez.
- **`scheduleAt` sin offset.** Se envía la hora de pared elegida
  (`2026-12-05T18:30:00`) junto con `timezone`; el Módulo 3 la interpreta en
  esa zona. Así la hora no depende de la zona del navegador.
- **Errores.** El Módulo 3 responde `{ status: "error", code, message }`.
  `ApiError.code` ahora lee `code` además de `error` (NestJS). Los 409
  `SCHEDULE_CONFLICT` y 422 `INVALID_METADATA` muestran el `message` del
  backend, que ya explica el motivo.
- **Consultas periódicas.** El Módulo 3 no ofrece WebSocket ni SSE; el estado
  solo se conoce consultando `status`. Se consulta cada 3 s cuando el cambio es
  inminente (faltan menos de 2 minutos o está publicando), cada 30 s si falta
  más o hay un reintento en espera, y se detiene en `published`, `failed`, 404
  o 401.
- **Recientes por navegador.** El Gateway no expone el listado de M3 para la cuenta. La UI recuerda en `localStorage` los
  `publishId` que programó, separados por cuenta. Es una comodidad local, no un
  listado del backend.

## Funciones no conectadas

- **Listado completo de la cuenta en M3:** su ruta de reconciliación es interna. Para consultar las filas disponibles usa el dashboard de M4.
- **Cancelar una publicación:** la cancelación existe en el servicio del
  Módulo 3, pero no tiene ruta HTTP.
- **Conectar la cuenta de YouTube (OAuth):** las rutas `/oauth2/*` exigen rol
  `admin` y no pasan por el gateway; el callback responde JSON en el dominio
  del módulo. Queda para una iteración posterior.
- **Video del Módulo 1:** en modo YouTube real el Módulo 3 sube un archivo de
  su carpeta local mientras el Módulo 1 no entregue el video (US-C3.4).

## Gateway

El Gateway de M4 publica registro, login, refresh y logout sin JWT y
protege `GET /api/auth/me` con Bearer. Configurar `VITE_API_BASE_URL` con
el origen HTTPS del Gateway, sin el sufijo `/api`. M3 usa una cookie Secure
en producción. Con HTTP el navegador puede perder la sesión al recargar.
Si hay dos orígenes, autorizar el de la UI en `GATEWAY_CORS_ORIGINS` y
`AUTH_ALLOWED_ORIGINS`.

Si la UI queda en otro dominio que el gateway, hace falta CORS con
credenciales y `AUTH_COOKIE_SAMESITE=none` en el Módulo 3. Lo recomendado es
servir la UI y el gateway bajo el mismo dominio.

## Desarrollo local sin gateway

`vite.config.ts` agrega un proxy solo si se definen estas variables (no son
`VITE_*`, no llegan al navegador). Crear `.env.local`:

```sh
VITE_API_BASE_URL=http://localhost:5173
DEV_PROXY_MODULE3=http://localhost:8000
# Opcional, si el Módulo 1 corre en local:
# DEV_PROXY_MODULE1=http://localhost:3000
```

El proxy envía `/api/publish/*` y `/api/auth/*` al Módulo 3 (y
`/api/publish/health` a su `/health`), y `/api/content/*` al Módulo 1. La UI
queda en el mismo origen que la API: sin CORS y con la cookie de sesión
funcionando.

El Módulo 3 se levanta con `docker compose up` en `DPMod3-2026`. Para probar
por HTTP fuera de `localhost`, usar `AUTH_COOKIE_SECURE=false`.

Para la demo, conviene levantar el Módulo 3 con `MOCK_LATENCY_SECONDS=8`.
Con la latencia por defecto la subida simulada dura menos que el intervalo de
consulta (3 s) y la línea de tiempo salta de *Programada* a *Publicada* sin
mostrar *Publicando*.

## Verificación histórica de la integración inicial

| Criterio | Resultado | Evidencia |
| --- | --- | --- |
| Type-check y build | PASS | `npm run build` |
| Pruebas unitarias | PASS | `npm test`: sesión, API, consultas periódicas, fechas y tarjeta de programar |
| Los tests fallan si se rompe la protección | PASS | Sin el refresh único y sin el corte en estado final, los tests fallan |
| Flujo contra el Módulo 3 real (`dev` en `a258765`, modo mock) | PASS | Por el proxy de Vite: registro, login, refresh con CSRF (403 sin la cabecera), programar, 409 duplicado, 409 fecha pasada, 422 zona inválida, `pending → publishing → published`, otra cuenta recibe 404 |
| Navegador (Edge headless) | PASS | Registro con validación, login, programar *En 2 min*, seguimiento *Programada → Publicando → Publicada*, 409 visible, sesión recuperada al recargar, otra cuenta ve "No existe…", sin desborde horizontal a 390 px |
| A través del gateway | NOT VERIFIED | Depende del parche del issue #11 en el gateway |
