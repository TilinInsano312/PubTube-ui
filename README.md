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
