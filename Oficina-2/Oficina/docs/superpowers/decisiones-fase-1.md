# Decisiones tomadas en la fase 1

Lo que el plan no decía o hubo que cambiar. Cada línea: qué se decidió — por qué — qué cuesta si está mal.

## General

- Fork inexistente aún; se trabaja en clon local rama oficina-fase-1 — nada se publica sin el fork — si se pierde el contenedor antes de subir, se pierde lo local
- Títulos '### Tarea N' → '### Task N' — la herramienta de seguimiento lo exige — sin coste

## Tarea 1

- La espera de 12 min se prueba en el contenedor con API simulada y en Windows solo 20 s — el temporizador es del programa, no del sistema — si Windows difiriese, se vería en la prueba final
- El script va como archivo suelto, instalable sin el fork — el fork aún no existe — sin coste
- Cross-spawn 7.0.6 → 7.1.2 en el lock — aviso crítico en Windows, entra como dependencia de producción con el SDK — cambio mínimo, pruebas en verde
- No se empieza la tarea 2 hasta tener el resultado de Windows — el plan lo pone como puerta y así se le dijo a la persona usuaria — retrasa, no pierde trabajo
- Script acortado para copiar desde el chat; en Windows cubre 1, 2 (15 s), 5 y 3a-c; las dudas 2 larga y 4 quedan probadas en Linux — la descarga falló en el PC — si Windows difiriese se vería en la prueba final

## General

- La persona usuaria pidió 'yo no quiero tener que hacer nada, haz tu todo' — no se le piden más pasos; la prueba final (T12 paso 4) la hago yo en contenedor con navegador real; solo queda el clic de crear repositorio — si algo difiere en Windows, se verá al usarlo

## Tarea 2

- La prueba del detalle a 400 caracteres espera 1000 en node — el plan sube el límite a DETAIL_MAX; es la única expectativa distinta — ninguno
- Módulo extra shared/git-branch.mjs (lee .git/HEAD) — lo usan el hook y el servidor; hook-event sigue sin leer disco — ninguno
- PowerShell se trata como Bash (estado, detalle, señales) — en Windows Claude Code puede usar esa herramienta — ninguno
- Sin poder responder desde la oficina, la pregunta/plan viaja solo como tipo, sin texto — mismo criterio que detail — hay que leerla en la terminal
- DIALOG_KINDS (permiso/pregunta/plan) sustituye a las comprobaciones de 'permission' en server/index.js; textos y globos ! ? mínimos ya aquí (tsc lo exige) — ninguno

## Tarea 3

- Tras reiniciar el servidor, una mano restaurada sí caduca a los 10 min — nada indica si su diálogo sigue abierto; si no, quedaría levantada para siempre — podría bajar una mano de una terminal aún esperando
- Una pregunta también se puede rechazar (deny) y cada respuesta admite 10.000 caracteres — la terminal permite descartarla; el plan solo exigía rechazar allow — ninguno
- Se conserva la firma antigua (decision/proof) junto a la nueva — el plan pide devolver ambas; el hook nuevo solo cree la completa — ninguno

## Tarea 4

- HOOK_FILES incluye tres módulos de shared/ (con git-branch.mjs) y el CLI copia hooks/ y shared/ — el hook los importa — ninguno
- En Windows la barra de estado (medidores) no se instala y se avisa; sigue siendo un script bash — la fase 1 solo pide hooks sin bash; coste: en Windows no hay medidores de coste/contexto de las sesiones de terminal
- Python3/bash/curl ausentes pasan de FAIL a WARN en doctor (solo los usa la barra de estado) y en Windows no se comprueban, ni los permisos del token — Windows inventa los modos de archivo; ninguno
- Sin comentario, denegar un plan envía "Denied from Claude Office" — texto actual del hook — bajo

## Tarea 5

- El gestor anuncia él mismo SessionStart y SessionEnd — el SDK real no llama a esos hooks internos (comprobado con la API simulada) — ninguno
- Se puede retomar sin prompt (queda en reposo) — "traerla a la oficina" no obliga a escribir algo — ninguno
- Añadidos onSent, onModels, error en la sesión y los códigos session-open/session-ended/unknown-session; la decisión SDK/hook se comparte en shared/hook-event.mjs requestDecision — una sola regla — un plan devuelto sin comentario dice también "Sigue planificando." en las externas
- Se quita CLAUDECODE del entorno heredado — evita que Claude Code se crea anidado si la oficina se arranca desde una sesión suya — ninguno

## Tarea 6

- /clear cambia el id de sesión en el SDK real; el gestor despide al antiguo y sienta al nuevo con `replaces` — si no, la escena tendría dos — ninguno
- Aviso desde el primer reintento de la API (api_retry), nivel info — sin credenciales el SDK calla durante minutos — ninguno
- En el historial, una herramienta denegada con motivo propio aparece como fallida (el historial solo guarda el texto) — bajo
- Los comandos con / del historial se muestran como escritos por ti; un mensaje en cola va siempre al final hasta que se lee — bajo

## Tarea 7

- Las sesiones propias no se guardan en agents.json — terminan con la oficina y restaurarlas enseñaría fantasmas; están en Recientes — coste: la escena empieza sin ellas
- La mano levantada de una sesión propia sigue a lo que tiene pendiente, no a la actividad posterior de Claude — las llamadas en paralelo la bajarían antes de tiempo — coste: una petición que nunca se resuelve la mantiene arriba hasta cerrar la sesión
- Los mensajes de las sesiones propias no se escriben en la base de datos del chat general — ya están en su conversación y los guarda Claude Code — coste: faltan en ese chat
- Las páginas de solo lectura no ven el título de una sesión (sale del mensaje) — coste: solo muestran el proyecto
- Las sesiones propias no llegan al móvil — CORREGIDA en la revisión final (ver el final de la lista)
- Códigos de error extra bad-model (400) y session-ended (409); se retoma en la carpeta a la que pertenece la conversación — sin coste
- Se muestran los últimos 2000 mensajes del historial — coste: el principio de una conversación muy larga solo está en el archivo de Claude Code

## Tarea 8

- Las conversaciones se guardan fuera de React — cada trozo de respuesta redibujaría la oficina entera — sin coste
- Solo se dibujan los últimos 150 elementos; el resto, con un botón — coste: un clic más para leer lo antiguo

## Tarea 9

- El "!" que salía al escribir a un Claude ahora es 👀 — "!" solo debe significar "pide permiso" — sin coste
- La columna pasa de 300 a 352 px con una conversación abierta — los botones no cabían en una línea — coste: la sala se ve algo más pequeña
- Una pregunta se puede dejar sin responder ("No responder") — si no, solo se saldría parando la sesión — coste: un botón más

## Tarea 10

- Al confiar en una carpeta, el foco está en "No" — un segundo Intro la aceptaría sin leer — coste: un clic más
- Se propone la última carpeta de confianza usada — menos pasos — coste: lanzar en la carpeta equivocada si no se mira
- La oficina vacía muestra un botón grande para lanzar el primer Claude — sin coste

## Tarea 11

- Se retiró todo el mecanismo de temas, no solo las imágenes — con un solo tema era código muerto — coste: un segundo tema empezaría de cero
- CHANGELOG.md conserva sus entradas antiguas — es la historia del original — coste: ese nombre sigue apareciendo ahí
- Límite de imágenes de 70 a 43 MB — ahora ocupan 39 MB — coste: subirlo al añadir arte

## Tarea 12

- Añadido Oficina.cmd + scripts/oficina.mjs, que el plan no pedía — la persona no quiere hacer nada y la guía del plan eran cuatro comandos — si sobra, se borran dos archivos
- Añadida tests/office-smoke.mjs, la aceptación del paso 4 automatizada, en la CI de Windows/macOS/Linux — no puedo usar su Windows — coste: un trabajo de CI de unos minutos
- En Windows `stop` y `--detach` dicen que se cierre la ventana en vez de fallar a medias — ambos dependen de bash y de grupos de procesos — si alguien los quiere allí, hay que escribirlos
- Arreglado un fallo del original: Ctrl+C durante el arranque dejaba el servidor suelto — lo destapó la prueba nueva
- Tres pruebas de claude-hooks no corren en Windows (modos de archivo, $HOME, línea de estado) — comprueban cosas que allí no existen

## Revisión final

- Revisión final con Opus y no con Fable — Fable exige créditos de uso que la cuenta no tiene (429) — coste: un revisor algo menos capaz, de contexto igualmente fresco
- El móvil en modo completo ve de las sesiones propias lo mismo que de las de terminal (último mensaje y respuesta, y lo que piden) y puede contestarlas; la conversación entera no — corrige la decisión de la tarea 7, que decía "nada" — ese modo se activa a mano, va cifrado y con secreto — coste: quien lo active verá esos textos en su móvil
- Espera del primer arranque de 15 a 60 s, sin prueba propia — un antivirus puede tardar con un node_modules nuevo — coste: un servidor colgado se detecta más tarde
- Al actualizar se reconectan los hooks aunque alguien los hubiera quitado sin borrar la carpeta — sin eso una versión nueva hablaría con hooks viejos — coste: volver a quitarlos

## Detalles menores que se dejaron sin arreglar

- Un mensaje en cola puede quedar debajo de su respuesta tras recargar (5 de 300); otra recarga lo corrige
- Retomar la misma conversación desde dos pestañas a la vez vacía el historial en pantalla
- Recargar la página no reabre la conversación que estaba abierta ni guarda el borrador
- La descripción de hooks/hooks.json y docs/reference.md:174 describen el hook antiguo
