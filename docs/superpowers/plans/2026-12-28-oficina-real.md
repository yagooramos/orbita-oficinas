# Oficina real: plan

**Objetivo:** mandar tareas a Claude, Codex u otra IA desde Órbita Isométrica.
**Diseño:** [2026-12-28-oficina-real-design.md](../specs/2026-12-28-oficina-real-design.md)
**Arquitectura:** un servidor de Node sin dependencias sirve el HTML y arranca cada IA por su línea de comandos. La página lee el estado por eventos. Sin servidor, la página es la demo de siempre.

| Pieza | Responsabilidad | Prueba |
| --- | --- | --- |
| `servidor/ias.mjs` | Encontrar cada IA, arrancarla y traducir lo que dice | `tests/oficina.test.mjs` con IAs simuladas |
| `servidor/equipo.mjs` | Estado, conversación, permisos y carpeta de cada agente | La misma |
| `servidor/servidor.mjs` | Página, API, clave de sesión y rechazo de otras páginas | La misma |
| `servidor/oficina.mjs`, `Orbita.cmd` | Abrir con doble clic, una sola oficina a la vez | A mano |
| `src/live.ts`, `src/Office.tsx` | Conversación, permisos y ajustes de IA en la sala | `tests/oficina-web.mjs` |

## Fallos que hay que cubrir

1. La IA no está instalada, no tiene sesión o ha llegado a su límite: se ve el motivo en la conversación.
2. Se cierra la oficina a mitad de una tarea: al volver, el agente lo cuenta y se puede seguir.
3. Otra página del navegador intenta mandar órdenes: se rechaza.
4. Una tarea con comillas, saltos de línea o `&` llega intacta y no ejecuta nada.
5. Se quita de la sala un agente que está trabajando: se detiene.
