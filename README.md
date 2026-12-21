# PubTube-Mod4-ui
Frontend PubTube Modulo 4 Para la asignatura de direccion de proyecto

PubTube-ui es el repositorio de la UI del Módulo 4. El frontend funcional está
inicializado con **Vue 3 + Vite + TypeScript**.
Grafana será la UI técnica de observabilidad, con Prometheus en infraestructura/backend.

## Desarrollo del frontend

```sh
npm install
npm run dev
```

Para usar todos los módulos en desarrollo, configura en `.env.local`
`VITE_API_BASE_URL=/` y `DEV_PROXY_GATEWAY=http://127.0.0.1:8000` si el
Gateway escucha en ese puerto. Reinicia Vite después de cambiar el archivo.
El proxy reenvía `/api/` y tiene prioridad sobre los proxies individuales.
Las URL firmadas de Garage deben ser accesibles desde el navegador.

Integraciones por módulo: [Módulo 1](docs/module1/frontend.md) y
[Módulo 3](docs/module3/frontend.md), que explica también cómo probar en
local con el proxy de Vite.

Para validar el build de producción:

```sh
npm run build
```

## Desarrollo asistido por agentes

La fábrica en [agents/](agents/README.md) adapta la de PubTube-Mod4 a este repositorio.
Incluye estado del ciclo, perfiles, skills, orquestador, harness, plantillas y tests.
Consultar [AGENTS.md](AGENTS.md), la [guía de desarrollo](docs/agentic-development.md),
el [Design System](docs/design-system.md) del frontend y el
[formato de tareas JSONL](tasks/README.md).
El estado y la trazabilidad de US-D5 están en
[docs/us-d5-status.md](docs/us-d5-status.md).

Requisitos: Python 3.10 o posterior; pytest solo para ejecutar tests.
El código de la fábrica usa la biblioteca estándar, sin dependencias frontend.

```sh
python -m agents.harness.run_agent_loop "Preparar tarea UI" --ac "Alcance y evidencia definidos" --scope "agents/"
python -m compileall -q agents
python -m pytest -q agents/tests
```

Flujo Git: `main -> develop -> feature/*`. Preparar contrato, implementar,
validar, revisar diff y abrir PR hacia `develop`. El merge se autoriza por separado.
El frontend funcional base está inicializado; las features de producto se
agregarán según contratos y tareas autorizadas.

## Observabilidad técnica (US-D7-T4)

Grafana y el dashboard **PubTube Gateway** se provisionan desde archivos
versionados. Grafana utiliza el Prometheus existente de PubTube-Mod4/develop
por la red Docker `pubtube-network`; levantar el backend primero.
Ver [arranque, credenciales, paneles y reconstrucción](docs/grafana.md) y el
[contrato de siete pasos](tasks/us-d7-t4-grafana.jsonl).

```sh
# Con GRAFANA_ADMIN_PASSWORD definida en el entorno:
docker compose -f docker-compose.observability.yml up -d --wait
python scripts/observability/verify_grafana.py
```

Grafana es diagnóstico técnico. Vue es la UI funcional del producto.

## Integración continua y publicación

[GitHub Actions](.github/workflows/ci.yml) valida cada PR y los pushes a
`main` y `develop`. Ejecuta las pruebas de la fábrica y del frontend, verifica
tipos, compila la UI, valida el Compose de Grafana sin iniciar servicios y
comprueba por HTTP que Nginx sirve el HTML generado.

Antes de integrar en `develop`, definir `VITE_API_BASE_URL` en Settings →
Secrets and variables → Actions → Variables con la URL pública del Gateway
accesible desde el navegador. Para la VPS con proxy HTTPS usar `/` para que
las peticiones a `/api/` compartan origen, protocolo y puerto con la UI.
Vite incorpora este valor al bundle durante
el build. No incluir secretos. Los proxies de desarrollo no se aplican en Nginx.

Solo un push a `develop` con todas las validaciones aprobadas publica
`ghcr.io/tilininsano312/pubtube-ui:develop` para Linux amd64 y arm64.
Se reutiliza el directorio `dist/` probado. La publicación no despliega la VPS.

Para reproducir la validación de la UI con Node.js 24 y Docker:

```sh
npm ci
npm test
npm run build
docker build -t pubtube-ui:ci .
docker run --rm -p 127.0.0.1:8080:80 pubtube-ui:ci
```
