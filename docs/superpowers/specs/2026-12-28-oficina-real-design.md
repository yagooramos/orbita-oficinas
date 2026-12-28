# La oficina deja de ser una demo

**Petición:** que funcione de verdad, solo para su dueño, y que el README explique cómo usarla con cualquier IA (Codex, Claude, etc.). **Aprobado el 2026-12-28.**

## Qué hace

- Doble clic en `Orbita.cmd`: arranca un programa local y abre la sala en el navegador.
- Cada agente tiene una IA, una carpeta de trabajo y un permiso: solo leer, o también cambiar archivos.
- Se le escribe una tarea desde la sala, se lee su respuesta, se le puede detener y se sigue otro día donde se dejó.
- Estados reales: teclea cuando trabaja, espera cuando necesita una respuesta y descansa cuando termina.
- Claude pregunta en la oficina antes de algo delicado. Codex trabaja dentro del límite elegido, sin preguntar.
- Las demás IAs se añaden indicando su comando.

## Caminos considerados

| Camino | A favor | En contra |
| --- | --- | --- |
| **Mandar tareas desde la oficina (elegido)** | Se trabaja desde la sala | Necesita un programa local |
| Solo mostrar las sesiones de las terminales | Más sencillo | No se puede mandar nada desde la sala |

## Reglas que no se rompen

1. El programa solo escucha en `127.0.0.1` y exige una clave de sesión aleatoria. Rechaza peticiones de otras páginas.
2. No existe un modo sin límites ni sin permisos.
3. Las conversaciones y los ajustes viven en la carpeta del usuario, `.orbita`, nunca en el proyecto.
4. La oficina no pide ni guarda claves: usa la sesión que cada IA ya tenga iniciada.
5. Si algo falla al pedir un permiso, la respuesta es no.
6. Los comandos de otras IAs se ejecutan sin intérprete de órdenes: la tarea nunca se convierte en una orden del sistema.
7. El HTML suelto sigue siendo una demo y lo dice.

## Fuera de esta versión

Acceso desde el móvil u otros ordenadores, agentes que se mandan tareas entre sí, y ver las sesiones abiertas en terminales.
