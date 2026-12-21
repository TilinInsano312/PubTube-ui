# Frontend e integración del Módulo 1

Studio usa el Gateway y el cliente de `src/features/studio/api/content.api.ts`.
La biblioteca muestra el catálogo real de M1 en cuadrícula o lista, con
paginación y filtro de estado. En M1 `6088c44`, el catálogo incluye
los videos propios y los de visibilidad pública. La versión desplegada de M1
determina qué filas puede consultar la cuenta.

El editor consulta la versión vigente y el historial. Solo admite cambios para
el ID confirmado por el servidor. Al guardar un borrador, M1 lo pasa a listo.
La programación y el seguimiento se explican en [M3](../module3/frontend.md).

## Contratos HTTP confirmados

| Operación | Ruta | Uso en la UI |
| --- | --- | --- |
| Crear multipart | `POST /api/content/init` | Envía filename, MIME, sizeBytes y SHA-256; maneja 409 de duplicado. |
| Obtener URL para una parte | `GET /api/content/:sessionId/part/:partNumber` | La respuesta contiene `{ url }`; el navegador envía la parte con `PUT` a Garage. |
| Consultar partes | `GET /api/content/upload/:sessionId/status` | Carga las partes completadas de la sesión. |
| Completar multipart | `POST /api/content/upload/:sessionId/complete` | Envía `{ parts: [{ PartNumber, ETag }] }`; recibe contentId y checksum verificado. |
| Catálogo | `GET /api/content` | Admite `page`, `size` y `status`. |
| Historial | `GET /api/content/:contentId/history` | Devuelve `status`, `currentMetadata` e `history`. |
| Miniatura | `POST /api/content/:contentId/thumbnail` | Formulario multipart con el campo `file`. |
| Leer versión puntual | `GET /api/content/:contentId/metadata/versions/:version` | Permite consultar versiones anteriores. |
| Crear versión de metadatos | `PUT /api/content/:contentId/metadata` | Envía title, description, tags y visibility (`public`, `unlisted`, `private`). |

El cliente agrega `x-correlation-id` a las llamadas NestJS. No lo agrega a las
peticiones de bytes a Garage ni envía el archivo al servidor NestJS.

## Funciones no conectadas

- **Búsqueda global y filtro de fechas** no están disponibles en el catálogo de M1.
- **Reproducción** requiere una URL del video. La URL de miniatura solo permite mostrar la portada.
- **Cancelar/eliminar sesión multipart:** no hay ruta HTTP. “Detener envío” solo
  aborta la solicitud del navegador; la sesión remota queda bajo la política de
  limpieza/lifecycle del backend. No se afirma que el servidor la canceló.
- **Cuenta/canal YouTube:** no se crea ni se inventa una identidad de canal.

## Gateway y CI del Módulo 1

La integración del módulo con el Gateway usa esta configuración:

| Parámetro | Valor M1 |
| --- | --- |
| `MODULE_SLOT` | `1` |
| `MODULE_PORT` | `8000` |
| Health interno | `GET /health` |
| Smoke test público | `GET /api/content/health` |
| Host interno en la red Docker | `http://module1-api:8000` |
| Gateway público informado | `http://148.116.105.83:8000` |
| Imagen GHCR prevista | `ghcr.io/sebasinmas/pubtube-modulo1:develop` |

El Gateway enruta `/api/content/health` a `/health` y las rutas `/api/content`
de contenido hacia M1. La tabla de endpoints de producto arriba describe las
rutas públicas de contenido. La GitHub Action del módulo debe ejecutar pruebas,
construir la imagen, iniciar módulo y Gateway y pasar el smoke test a través del
Gateway antes de publicar. Solo publica en un `push` a `develop` y requiere
`contents: read` y `packages: write`. Tras el primer push se debe habilitar la
descarga pública del paquete desde GitHub Packages.

## Requisitos para integración runtime

1. Usar el origen del Gateway o el proxy local descrito en el README.
2. Iniciar sesión. El cliente añade el JWT en memoria y usa `withSession` para
   renovar una vez ante un 401. El PUT a Garage usa solo la URL firmada.
3. Permitir el origen de la UI en Garage para PUT y exponer `ETag` por CORS.
   Una página HTTPS necesita URL firmadas accesibles por HTTPS.
