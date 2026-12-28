# Órbita Isométrica

Una oficina en pixel art donde trabajan tus agentes de IA. Abres una sesión en una carpeta y un personaje entra por la puerta, se sienta y se pone con ello. Lo ves teclear, levantar un globo cuando te necesita y dormirse cuando acaba. Funciona con **Claude**, **Codex**, **Gemini**, los modelos de **NVIDIA** y cualquier otra IA que se use desde la terminal.

![Cuatro sesiones: una pide permiso y otra tiene una pregunta](./vistas/oficina-real.png)

[Las 20 salas](./vistas/salas.png) · [Galería de mundos](./vistas/mundos.png) · [Los 40 personajes](./vistas/personajes.png) · [Editor de muebles](./vistas/muebles.png) · [16 agentes](./vistas/dieciseis-agentes.png) · [Móvil](./vistas/movil.png)

## Ponla en marcha

**Necesitas** [Node.js](https://nodejs.org) 22 o posterior y al menos una IA:

| IA | Prepararla |
| --- | --- |
| [Claude Code](https://code.claude.com/docs) | `npm install -g @anthropic-ai/claude-code`, y ejecuta `claude` una vez para iniciar sesión |
| [Codex](https://developers.openai.com/codex/cli) | `npm install -g @openai/codex`, y ejecuta `codex` una vez para iniciar sesión |
| [Gemini](https://antigravity.google/docs/cli) | Con Antigravity CLI, de Google. En PowerShell: `irm https://antigravity.google/cli/install.ps1 \| iex`. Abre otra terminal y ejecuta `agy login` para iniciar sesión |
| [NVIDIA](https://build.nvidia.com) | Sin instalar nada: consigue tu clave gratis en su web y pégala en la oficina |
| Otra | Como indique su web. Después [añádela por su comando](#usar-otra-ia) |

1. En GitHub, pulsa **Code → Download ZIP** y descomprímelo.
2. Entra en `Orbita Isometrica` y abre la oficina:
   - **Windows:** doble clic en `Orbita.cmd`.
   - **Mac o Linux:** `npm start` en una terminal dentro de esa carpeta. No se ha probado en esos sistemas.
3. Se abre la sala en el navegador. Deja abierta la ventana negra mientras trabajen tus agentes: al cerrarla, se cierra la oficina.

No hace falta `npm install`. Si vuelves a abrir `Orbita.cmd` con la oficina en marcha, te lleva a la misma. **Para actualizarla**, cierra antes la ventana negra.

## Abre una sesión

1. Pulsa **Nueva sesión**.
2. Elige la IA y la carpeta del proyecto, y escribe la tarea.
3. Pulsa **Empezar**. La primera vez en cada carpeta te pregunta si confías en ella.

El personaje lleva el nombre de la carpeta. Púlsalo para ver su conversación a la derecha: lo que va diciendo, los archivos y comandos que usa, y una caja para seguir escribiéndole. Si está ocupado, lo que escribas espera su turno. **Parar** corta la tarea y **Despedir** cierra la sesión.

En **Nueva sesión → Conversaciones recientes** retomas cualquier conversación, también las que empezaste en la terminal con Claude Code.

### Cuando te necesita

| Globo | Qué pasa |
| --- | --- |
| `!` | Pide permiso. Ves el comando o el cambio entero antes de decidir |
| `?` | Tiene una pregunta con opciones. También puedes escribir otra respuesta |
| `? plan` | Ha preparado un plan. Lo apruebas o le dices qué cambiar |
| `⏳` | Espera su turno porque NVIDIA limita las peticiones por minuto |
| `✕` | Se ha detenido. Entra para ver por qué y retomarlo |

Las peticiones aparecen también abajo a la derecha, así que puedes contestar sin abrir la conversación.

### Cuánto hace sin preguntar

| Modo | Qué hace | IAs |
| --- | --- | --- |
| **Preguntar** | Pide permiso antes de cambiar archivos o ejecutar comandos | Claude, Gemini, NVIDIA |
| **Aceptar ediciones** | Cambia archivos de su carpeta sin preguntar | Claude, Gemini, NVIDIA, Codex |
| **Planificar** | Mira y prepara un plan. No cambia nada hasta que lo apruebes | Claude, Gemini, NVIDIA |
| **Automático** | Claude decide qué es seguro y solo pregunta lo dudoso | Claude |
| **Solo leer** | Mira y responde. El propio Codex se encarga de que no pueda escribir | Codex |

Cada sesión nueva empieza en el modo más prudente. Codex no pregunta: trabaja dentro de lo que permite su modo. Las reglas que ya tengas en Claude Code también cuentan: lo que allí permitas siempre, aquí no se pregunta. Con Gemini cuentan las de Antigravity, salvo al escribir archivos: ahí decide el modo que elijas aquí.

**El uso cuenta en tu cuenta.** Cada tarea gasta el mismo límite o saldo que si la escribieras en la terminal.

## Ver también tus terminales

Pulsa **En marcha**, arriba a la derecha, y activa **Ver mis sesiones de la terminal**. Las sesiones de Claude Code que abras a partir de entonces en cualquier terminal entran en la sala y puedes contestar desde aquí lo que pidan. **Traer una copia aquí** sigue esa conversación en la oficina sin tocar la de la terminal.

Ese botón añade un aviso a los ajustes de Claude Code (`.claude/settings.json`), guarda antes una copia del archivo y no cambia nada más. Desactívalo para quitarlo. Hazlo antes de borrar o mover la oficina.

## Usar otra IA

Sirve cualquier programa que reciba un texto y escriba la respuesta. Pulsa **En marcha** y añade su nombre y su comando:

| IA | Comando |
| --- | --- |
| [OpenCode](https://opencode.ai/docs/cli/) | `opencode run {tarea}` |
| [Ollama](https://docs.ollama.com/cli), sin Internet | `ollama run llama3.2` |

Estos dos comandos salen de su documentación y no se han probado con Órbita. Claude, Codex, Gemini y NVIDIA son los que vienen preparados.

- `{tarea}` es el sitio donde va tu mensaje. Si no lo pones, se envía por la entrada del programa.
- Si la ruta tiene espacios, ponla entre comillas: `"C:\Mis programas\ia.exe" {tarea}`.
- Órbita le recuerda los últimos mensajes en cada tarea.
- Órbita **no puede limitar** a estas IAs. Mira en su documentación qué hacen sin preguntar y evita las opciones que aprueban todo.
- No escribas claves en el comando. Usa el inicio de sesión de la propia IA.

## Quitar una IA

Pulsa **En marcha** y la papelera junto a su nombre. Despide antes las sesiones que tenga abiertas.

- **Claude, Codex, Gemini y NVIDIA** dejan de salir, pero no se borra nada: ni el programa, ni la clave, ni las conversaciones. Para recuperarlas, púlsalas en **Quitadas**, en ese mismo panel.
- **Las que añadiste tú** se borran de la lista. Para recuperarlas, vuelve a escribir su comando.

## Que te la instale tu IA

Si ya usas Claude Code, Codex u otra parecida, pégale esto:

```text
Descarga https://github.com/yagooramos/orbita-oficinas y lee "Orbita Isometrica/README.md".
Comprueba que tengo Node.js 22 o posterior y una IA de terminal con la sesión iniciada.
Dime qué falta antes de instalar nada. Después abre la oficina y explícame cómo abrir la primera sesión.
No me pidas claves ni las escribas en ningún archivo.
```

## Privacidad

- La oficina solo se puede abrir desde tu ordenador, y solo después de abrir `Orbita.cmd`. Otras webs no pueden darle órdenes.
- La sala, los ajustes y las conversaciones de Codex, Gemini, NVIDIA y otras IAs se guardan en la carpeta `.orbita` de tu usuario, fuera del proyecto. Las de Claude las guarda Claude Code donde siempre, y Antigravity guarda además su copia de las de Gemini. Nada de eso se sube a GitHub.
- La única clave que guarda es la de NVIDIA, si la pones: en `.orbita/nvidia.key`, sin cifrar, y solo la envía a NVIDIA. Para borrarla, pulsa **En marcha**, la llave junto a NVIDIA y **Olvidar la clave guardada**.
- Lo que escribes a un agente, y los archivos que lee para ayudarte, llegan a la empresa de esa IA, igual que en la terminal.
- Para borrar todo, desactiva las terminales, cierra la oficina y elimina `.orbita`. Los archivos que hayan creado los agentes están en la carpeta que elegiste.

## Si algo falla

| Qué ves | Qué hacer |
| --- | --- |
| Windows avisa de que el archivo viene de Internet | Pulsa **Más información → Ejecutar de todas formas** |
| La sala dice **Modo demo** tras actualizar | Sigue abierta la versión anterior. Cierra la ventana negra y abre `Orbita.cmd` |
| «No encontrada» junto a una IA | Comprueba que se abre desde una terminal y pulsa **En marcha → Volver a buscar**. Si acabas de instalarla, cierra y abre la oficina |
| Un mensaje de límite de uso | Es de tu cuenta de esa IA. Espera a la hora que indica o abre otra sesión con otra IA |
| Un modelo de NVIDIA «no contesta ahora» | Prueba con otro. Los que no responden salen al final de la lista |
| Pide iniciar sesión | Abre esa IA una vez en una terminal e inicia sesión |
| «Tu oficina está cerrada con llave» | Entra con `Orbita.cmd`, no escribiendo la dirección |
| «Es una carpeta demasiado amplia» | Elige la carpeta de un proyecto, no todo el disco ni tu carpeta personal |

## Solo quiero mirar

Abre [Órbita Isométrica.html](./Órbita%20Isométrica.html) con doble clic. Es una **demo** sin Internet ni IAs, con actividad de ejemplo. Lo que diseñes ahí se guarda en el navegador. Para llevarlo a la oficina, usa **Mundos → Exportar diseño** en la demo y **Mundos → Importar** en la oficina.

## Cada sala es distinta

- **Distribución.** Las 18 salas nuevas tienen su propio reparto: filas de estudio en la biblioteca, un corro alrededor de la hoguera en la sabana, dos aceras separadas por un paso de cebra en la ciudad de neón. La Estación y la Placa conservan el de las oficinas originales.
- **Muebles.** Cada mundo tiene su mesa, silla, banco y mesa baja, no los mismos con otro color: barriles y tabla de surf en la isla, vagonetas en la mina, trineos en el glaciar, una hoja de nenúfar en el pantano.
- **Piezas únicas.** Submarino, catapulta, puesto de ramen, forja, globo aerostático, róver, bar de playa y muchas más.
- **Suelo y color.** Tatamis, azulejos con estrellas, basalto con lava, nácar, hielo, asfalto mojado. Ningún suelo se repite.
- **Árboles.** Solo donde forman parte del lugar: jungla, bosque, jardín japonés y unas pocas palmeras o acacias en la isla, el oasis y la sabana.

## Cada sala forma parte de su paisaje

- **Terreno.** La base ya no flota sobre el fondo: descansa en un río, un arrecife, un campo de lava o una azotea. La orilla tapa parte del borde. El terreno depende del fondo, así que cualquier base encaja en cualquier paisaje.
- **Luz.** La sala, los muebles y los personajes reciben el color del paisaje, y de noche oscurece todo a la vez.
- **Habitantes.** Cada mundo tiene diez personajes propios, con accesorios como escafandras en el espacio, gorros en el hielo o sombreros de paja bajo la lluvia. En el agua flotan y en la Luna dan saltos lentos.

Al cambiar de fondo o de mundo, el equipo se adapta y conserva nombres, tareas y proveedor. Los personajes que hayas elegido a mano no cambian. Con una foto propia de fondo no hay terreno ni luz de color.

## Qué puedes hacer

- **Mundos.** Mira tu equipo en cada mundo con la vista previa y pulsa **Usar mundo**. El corazón guarda favoritos.
- **Personalizar → Espacio.** Combina 20 fondos con 20 bases, cambia el tono, elige día o noche o usa tu propia imagen. Si no has tocado los muebles, cada base trae su distribución. Si ya los has colocado a tu gusto, se quedan en su sitio y cambian de estilo.
- **Personalizar → Muebles.** Arrastra cualquier pieza, muévela con las flechas, gírala, duplícala o quítala. Al mover o girar una mesa van con ella la silla y el agente. Hay 13 piezas por cada mundo nuevo, además de las de Claude, NVIDIA y Órbita. **Recuperar la distribución original** deshace la colocación.
- **Personalizar → Agentes.** Quién se sienta en cada puesto: la primera sesión usa el primer perfil, y así. Hasta 16 perfiles, con 40 animales y criaturas, los 34 personajes anteriores y 14 accesorios. **De este mundo** muestra los habitantes del paisaje y **Adaptar el equipo a este mundo** viste a todos, también a los elegidos a mano. Si faltan mesas, se monta un puesto nuevo mientras quede sitio.
- **Personalizar → Ambiente.** Clima, destellos, animaciones y qué hacen los agentes en las pausas.

**Ctrl+Z** deshace en el editor y **Ctrl+Mayús+Z** rehace. **Escape** cierra diálogos y la vista ampliada.

## Traer diseños anteriores

En la versión antigua usa **Exportar diseño** y aquí **Mundos → Importar**.

- De **Órbita** se conservan los muebles, las posiciones y el equipo. El cielo se sustituye por el paisaje de esa base.
- De **Órbita Mundos** se conservan el equipo, el fondo, la base y el ambiente. Los puestos se reparten en la sala nueva.

Lo guardado con las versiones anteriores de esta misma carpeta se recupera solo. Una sala sin retocar estrena la distribución nueva y una colocada a tu gusto se queda como está. En la demo, el diseño se guarda en el navegador: exporta una copia antes de cambiar de equipo, mover el HTML o borrar los datos del navegador.

## Desarrollo

Hace falta una versión reciente de Node.js, y Edge para las pruebas de navegador y para dibujar.

```powershell
npm ci
npm run dev
npm run build
```

| Orden | Qué comprueba |
| --- | --- |
| `npm test` | La sala, y el programa local: sesiones, permisos, terminales, NVIDIA y quién puede entrar |
| `npm run test:browser` | Recorrido completo de escritorio, guardado, anchuras y accesibilidad con axe-core |
| `npm run test:movil` | Uso táctil emulado, animaciones, movimiento reducido y demo |
| `npm run test:oficina` | La oficina real en el navegador, con IAs simuladas que no gastan uso |
| `npm run test:worlds` | Los 20 mundos: imágenes, etiquetas sin solapes y agentes dentro de la sala |
| `npm run preview:images` | Capturas en `qa` |

Las comprobaciones automáticas no sustituyen una revisión con lector de pantalla o en un teléfono real.

### Cómo funciona la oficina

Un programa de Node sin dependencias sirve la página y abre cada IA por su línea de comandos.

| Archivo | Contenido |
| --- | --- |
| [servidor/oficina.mjs](./servidor/oficina.mjs) | Lo que arranca `Orbita.cmd` |
| [servidor/servidor.mjs](./servidor/servidor.mjs) | La página, sus órdenes y quién puede entrar |
| [servidor/sala.mjs](./servidor/sala.mjs) | Lo que pasa en la sala: sesiones, peticiones y actividad |
| [servidor/sesiones.mjs](./servidor/sesiones.mjs) | Abrir, retomar, parar y cerrar una sesión, y sus modos |
| [servidor/ias/](./servidor/ias/) | Cómo se habla con cada IA. Todas cuentan lo que hacen igual que Claude Code |
| [servidor/gancho.mjs](./servidor/gancho.mjs) | El aviso que ejecutan las terminales conectadas |
| [src/live.ts](./src/live.ts) · [src/talk.ts](./src/talk.ts) | Lo que la página sabe de la oficina y de la conversación abierta |
| [src/Conversation.tsx](./src/Conversation.tsx) · [src/Requests.tsx](./src/Requests.tsx) · [src/Office.tsx](./src/Office.tsx) | La conversación, las peticiones y la ventana de nueva sesión |

### Cómo se dibuja

Las bases y los muebles nuevos se modelan en 3D y se fotografían en pixel art con el mismo generador, cámara y escala que la oficina original de Claude. Por eso encajan con los muebles antiguos.

| Archivo | Contenido |
| --- | --- |
| [arte/lib.js](./arte/lib.js) | Generador original de la oficina de Claude |
| [arte/formas.js](./arte/formas.js) | Piezas reutilizables: árboles, rocas, corales, suelos |
| [arte/mundos.js](./arte/mundos.js) | Los 18 decorados nuevos |
| [src/planes.json](./src/planes.json) | Dónde va cada mueble en cada sala. Varios suelos se dibujan a partir de él |
| [arte/parajes.js](./arte/parajes.js) | El terreno y la orilla de los 20 paisajes |
| [arte/parajes.mjs](./arte/parajes.mjs) | `npm run arte:parajes` los dibuja y ajusta sus colores al fondo |
| [arte/fondos.mjs](./arte/fondos.mjs) | `npm run arte:fondos` afina el píxel de los fondos |
| [arte/dibujar.mjs](./arte/dibujar.mjs) | `npm run arte` los dibuja todos. `npm run arte -- 4 9` solo esos mundos |
| [arte/animales.mjs](./arte/animales.mjs) | `npm run arte:animales` reduce los personajes al marco antiguo |

Solo hay que ejecutarlos si cambias los dibujos: las imágenes ya están incluidas.

## Créditos

La forma de trabajar (sesiones, permisos, terminales y agente de NVIDIA) viene de Claude Office, de W17ant. Está detallado en [NOTICE.md](./NOTICE.md).

Órbita Isométrica une la sala de [Órbita](../Orbita/) con los mundos y personajes de [Órbita Mundos](../Orbita%20Mundos/). Los fondos y las láminas de personajes proceden de [Órbita Mundos](../Orbita%20Mundos/ILUSTRACIONES.md). Los recursos y el generador de las oficinas originales conservan sus licencias y avisos en [Claude](./public/art/claude/) y [NVIDIA](./public/art/nvidia/).
