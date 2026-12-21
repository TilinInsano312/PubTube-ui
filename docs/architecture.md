# Arquitectura Frontend de PubTube UI

## Objetivo y estado actual

Este documento define los límites y las decisiones de arquitectura para la UI
funcional del Módulo 4. Debe leerse junto con `AGENTS.md`, el README y la tarea
que se esté ejecutando.

El frontend Vue ya está inicializado como un scaffold funcional de Vite y cuenta
con una base de sistema visual, el shell de US-D5 y el primer cliente HTTP de
counts. El routing se limita a la sesión y aún no hay estado global. Por eso este
documento separa explícitamente lo que existe de lo que queda planificado:

- **Implementado:** Vue 3, Vite, TypeScript, Composition API, `<script setup>`,
  tokens de diseño base, estilos globales base, los patrones `AppShell`,
  `NavigationRail` y `Topbar` en `src/layouts/`, el cliente tipado de counts de
  dashboard en `src/api/`, Vue Router con las pantallas de login y registro
  (`src/router/`), y scripts npm `dev`, `build`, `preview`, `test` y `test:watch`.
- **Implementado fuera de Vue:** provisioning de Grafana y su compose de
  observabilidad; Grafana es la UI técnica y consume Prometheus del backend.
- **Planificado:** features de producto adicionales, cliente API para contratos
  aún no confirmados, Pinia, estilos/componentes de UI adicionales
  y pruebas de extremo a extremo.
- **No disponible en este repositorio:** el backend, sus endpoints efectivos,
  RabbitMQ, PostgreSQL y los contratos funcionales completos. No deben
  inventarse para avanzar una pantalla.

## Stack y herramientas

### Stack vigente

| Área | Tecnología | Estado |
| --- | --- | --- |
| UI | Vue 3 | Instalada en `package.json` |
| Build/dev server | Vite | Instalado y validado con `npm run build` |
| Lenguaje | TypeScript | Configurado con `vue-tsc` |
| Routing | Vue Router (historial con hash) | `/login`, `/register` y el Studio en `/` |
| Estilo de componentes | Composition API y `<script setup>` | Usado por el scaffold |
| Sistema visual base | `src/styles/tokens.css` y `src/styles/global.css` | Implementado |
| Iconografía | Lucide para Vue mediante `@lucide/vue` | Instalada en `package.json` |
| Gestor | npm | Confirmado por `package-lock.json` |
| Validación actual | `vue-tsc -b` + `vite build` | Script `npm run build` |

### Dependencias que todavía no forman parte del proyecto

Pinia, Tailwind CSS, Axios, Playwright, ESLint y Prettier
no están instalados actualmente. La iconografía de la UI usa Lucide mediante
`@lucide/vue`; la versión efectiva se define en `package.json`. Las demás
dependencias solo deben incorporarse cuando una tarea concreta las necesite,
con justificación y actualización del lockfile. La arquitectura no autoriza
asumir que esas herramientas ya existen.

## Límites del repositorio

```text
.
├── src/                         # Aplicación Vue funcional
├── public/                      # Assets públicos del frontend
├── docs/                        # Arquitectura, operación y observabilidad
├── agents/                      # Harness y orquestador del repositorio
├── observability/grafana/       # Dashboards y provisioning técnico
├── tasks/                       # Contratos de trabajo JSONL
└── docker-compose.observability.yml
```

La UI funcional vive en `src/`. La automatización de agentes, la documentación
y Grafana tienen responsabilidades distintas y no deben mezclarse con
componentes de producto.

El scaffold actual contiene `App.vue`, `main.ts`, estilos, assets y el
componente de ejemplo de Vite. Al iniciar la primera feature real, ese ejemplo
debe reemplazarse de forma acotada por componentes del producto; no se deben
crear capas vacías solo para completar una estructura ideal.

## Estructura objetivo de `src/`

Esta es una guía para cuando existan features reales; los directorios no deben
crearse anticipadamente sin una necesidad concreta.

```text
src/
├── api/                         # Cliente HTTP y funciones por contrato
├── features/                    # Funcionalidad específica del producto
├── layouts/                     # Composición compartida de páginas
├── router/                      # Rutas y guardia de sesión
├── stores/                      # Estado compartido que justifique Pinia
├── shared/
│   ├── ui/                      # Primitives sin conocimiento de una feature
│   ├── composables/
│   ├── types/
│   └── utils/
├── styles/
│   ├── tokens.css               # Fuente de verdad de valores visuales globales
│   └── global.css               # Base global mínima de la aplicación
├── App.vue
└── main.ts
```

`tokens.css` centraliza los valores visuales globales y `global.css` contiene
únicamente la base global de la aplicación. Los estilos específicos de vistas y
componentes permanecen locales al componente, preferentemente mediante
`<style scoped>`.

### `api/`

Los clientes de dominio pueden vivir en `features/<feature>/api/` y comparten `shared/api/http.ts`. Se prioriza `fetch` mediante
funciones pequeñas y tipadas. `src/api/dashboard.api.ts` refleja únicamente el
contrato `GET /api/dashboard`, con filtros de fechas y estado y paginación por `limit` y `offset`.
El dashboard y la actividad usan el cliente HTTP compartido y `withSession`
para enviar el JWT y reintentar una vez tras un 401. La base configurada es
el origen del Gateway sin el sufijo `/api`.

La vista de actividad consume `GET /api/events/stream` mediante SSE y conserva
los últimos 500 mensajes en memoria. Al reconectar envía `Last-Event-ID`.
La fuente y la autorización por propietario dependen de M4. Si el Gateway
responde 503, la UI ofrece reintentar. El historial por correlación se consulta en
`GET /api/events/{correlationId}` a través de M4, que filtra por propietario.
Con filas, el dashboard permite abrir el seguimiento de M3 por `publication_id`
y desde allí consultar el historial de M2 por `correlationId`. Sin proyección,
M4 puede responder solo con totales. Cuando hay resultados y faltan las filas,
Studio consulta `GET /api/publish` a través del Gateway. Limita la lectura a
la cuenta activa, valida el propietario y sigue el cursor hasta 50 páginas de
200 registros, igual que M4. Usa la última versión por publicación, ordena por
fecha programada descendente y aplica los límites inclusivos UTC a `scheduleAt`.
Los filtros de fecha de M3 se refieren a `updatedAt`, por lo que no se envían.
Si el historial falla, los totales de M4 se conservan.

Studio abre el dashboard al entrar o recargar con sesión activa. Biblioteca se
monta al visitarla por primera vez y conserva el editor o la carga al cambiar
de sección.

Studio conecta el flujo SSE al entrar, antes de abrir Actividad. Guarda en
`sessionStorage` hasta 50 referencias UUID por cuenta y pestaña, sin payloads
ni credenciales. Al abrir Actividad combina esas referencias con las de las
publicaciones de la cuenta y consulta sus eventos en grupos de diez, con dos
lecturas simultáneas como máximo. El Gateway vuelve a autorizar cada consulta.
Los eventos de carga y edición de otras pestañas que no tengan una referencia
conocida requieren una consulta manual. La UI reconoce los tipos históricos
y sus variantes con prefijo `m1.` o `m3.`.

Las funciones `*.api.ts` no deben contener componentes ni estado visual, ni
inventar rutas, payloads o respuestas. `useDashboardCounts` traduce la
respuesta a `loading`, `success`, `empty` y `error`, conservando los códigos
confirmados `401`, `422`, `429`, `500`, `503` y `504`; no agrega retry,
polling ni transporte en tiempo real.

### `features/`

Cada feature puede contener sus vistas, componentes, composables y tipos
específicos. No se crearán capas `domain`, `repositories` o `use-cases` salvo
que una necesidad demostrable justifique esa complejidad.

### `shared/`

Solo contiene elementos realmente reutilizables y sin conocimiento de una
feature. Un componente que conoce el dominio de publicaciones o notificaciones
pertenece a su feature, no a `shared/ui`.

### `stores/`, router y layouts

El estado local debe permanecer en el componente o composable. Pinia solo se
agregará para sesión, wizards que crucen rutas u otro estado compartido real.
Vue Router define tres rutas: `/login` y `/register` (pantallas completas, solo
sin sesión) y `/` (el Studio, solo con sesión). La guardia de `src/router/`
recupera la sesión con la cookie antes de decidir, así que la app siempre
empieza en el login si no hay sesión. Usa historial con hash (`/#/login`)
porque la imagen de nginx no reenvía rutas a `index.html`. Los layouts del
shell se incorporan cuando una composición raíz real lo requiere; `src/layouts/` contiene actualmente los
patrones compartidos de navegación y encabezado de US-D5.

## Flujo de datos

Cuando la funcionalidad esté disponible, el flujo esperado será:

```text
Vista / componente
        ↓
Composable o store, solo si aporta valor
        ↓
Funciones de api/*.api.ts
        ↓
Cliente HTTP compartido
        ↓
Backend del sistema
```

El flujo de counts de dashboard implementa este recorrido. Las decisiones de
autenticación, errores, polling o actualización en tiempo real deben basarse
en el contrato del backend correspondiente; para US-D5 no se agregan polling,
WebSocket, SSE ni retry automático.

## Integración y contratos

El backend se mantiene fuera de este repositorio. Antes de crear una llamada
o una vista, se debe localizar el contrato vigente en la tarea, documentación
o repositorio backend autorizado. Si no existe evidencia del endpoint o del
modelo, la implementación queda pendiente y se reporta la ambigüedad.

No se implementarán WebSockets, SSE, polling, autenticación ni rutas de negocio
por anticipación. Se usarán únicamente cuando una tarea y un contrato real los
autoricen. Las variables `VITE_*` son públicas en el navegador y nunca deben
contener secretos, contraseñas, tokens privados o credenciales.

## Observabilidad y Grafana

Grafana es la UI técnica de observabilidad y no debe reimplementarse dentro de
Vue ni incrustarse como sustituto de la UI funcional. Este repositorio versiona
su provisioning en `observability/grafana/` y lo levanta con
`docker-compose.observability.yml` sobre la red externa `pubtube-network`.

Prometheus y las métricas pertenecen al backend/infraestructura. La UI puede
consumir contratos o endpoints existentes cuando una tarea lo autorice, pero
no debe redefinir métricas, crear exporters ni usar `correlationId`, `eventId`,
usuarios, correos o títulos como labels Prometheus.

## Calidad y validación

Los comandos deben salir de los scripts reales de `package.json`:

```sh
npm ci
npm test
npm run build
```

`npm run build` ejecuta el type-check de `vue-tsc` y el build de Vite. Vitest ejecuta las pruebas con `npm test`. No hay script de lint. La fábrica Python se valida de
forma independiente con:

```sh
python -m compileall -q agents
python -m pytest -q agents/tests
```

## Fuentes de verdad y conflictos

- `AGENTS.md`: reglas operativas obligatorias para agentes.
- `docs/architecture.md`: límites y decisiones de arquitectura frontend.
- `docs/design-system.md`: reglas visuales, semántica de tokens, accesibilidad
  y criterios de evolución de la interfaz.
- `docs/agentic-development.md`: ciclo, harness, orquestador y evidencia.
- `docs/grafana.md`: operación de la observabilidad técnica.
- `tasks/*.jsonl`: alcance, criterios y validaciones de cada tarea.
- Contratos y documentación del backend autorizado: integración HTTP real.
- Código y lockfiles: estado efectivo de dependencias y scripts.

Si dos fuentes discrepan, no se debe elegir silenciosamente. Se debe señalar
la discrepancia, confirmar la fuente vigente y actualizar la documentación o
el código dentro del alcance autorizado.

## Principio general

Preferir la solución más pequeña que cumpla el requisito, sea legible y pueda
mantenerse. La escalabilidad debe surgir de límites claros entre features,
componentes, composables y servicios, no de capas preventivas sin consumidor.
