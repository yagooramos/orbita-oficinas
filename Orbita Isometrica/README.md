# Órbita Isométrica

Una oficina en pixel art donde trabajan tus agentes de IA. Pulsas un agente, le escribes una tarea y lo ves teclear, esperar tu respuesta o descansar cuando termina. Funciona con **Claude**, **Codex** y cualquier otra IA que se use desde la terminal.

![Nova pide permiso para ejecutar un comando](./vistas/oficina-real.png)

[Las 20 salas](./vistas/salas.png) · [Galería de mundos](./vistas/mundos.png) · [Los 40 personajes](./vistas/personajes.png) · [Editor de muebles](./vistas/muebles.png) · [16 agentes](./vistas/dieciseis-agentes.png) · [Móvil](./vistas/movil.png)

## Ponla en marcha

**Necesitas** [Node.js](https://nodejs.org) 22 o posterior y al menos una IA instalada, con la sesión iniciada:

| IA | Instalarla | Iniciar sesión |
| --- | --- | --- |
| [Claude Code](https://code.claude.com/docs) | `npm install -g @anthropic-ai/claude-code` | Ejecuta `claude` una vez |
| [Codex](https://developers.openai.com/codex/cli) | `npm install -g @openai/codex` | Ejecuta `codex` una vez |
| Otra | Como indique su web | [Añádela por su comando](#usar-otra-ia) |

1. En GitHub, pulsa **Code → Download ZIP** y descomprímelo.
2. Entra en `Orbita Isometrica` y abre la oficina:
   - **Windows:** doble clic en `Orbita.cmd`.
   - **Mac o Linux:** `npm start` en una terminal dentro de esa carpeta. No se ha probado en esos sistemas.
3. Se abre la sala en el navegador. Deja abierta la ventana negra mientras trabajen tus agentes: al cerrarla, se cierra la oficina.

No hace falta `npm install`. Si vuelves a abrir `Orbita.cmd` con la oficina en marcha, te lleva a la misma.

## Da la primera tarea

1. Pulsa un agente.
2. Elige su IA, su carpeta de trabajo y qué puede hacer.
3. Escribe la tarea y pulsa **Enviar**.

| Permiso | Claude | Codex | Otra IA |
| --- | --- | --- | --- |
| **Solo leer** | No tiene herramientas para cambiar archivos. Pregunta antes de mirar fuera de su carpeta | Windows, Mac o Linux le impiden escribir | Depende de su comando |
| **Cambiar archivos** | Modifica su carpeta y pregunta antes de ejecutar comandos | Trabaja dentro de su carpeta, sin preguntar | Depende de su comando |

Cuando un agente pide permiso, levanta un aviso en la sala con lo que quiere hacer, entero. **Permitir una vez** vale solo para esa vez. Las reglas que ya tengas en Claude Code también cuentan: lo que allí permitas siempre, aquí no se pregunta.

Cada agente recuerda su conversación, también al día siguiente. Si cambias su IA o su carpeta, empieza sin recuerdos.

**El uso cuenta en tu cuenta.** Cada tarea gasta el mismo límite o saldo que si la escribieras en la terminal.

## Usar otra IA

Sirve cualquier programa que reciba un texto y escriba la respuesta. Pulsa **En marcha**, arriba a la derecha, y añade su nombre y su comando:

| IA | Comando |
| --- | --- |
| [Gemini CLI](https://geminicli.com/docs/cli/headless/) | `gemini -p {tarea}` |
| [OpenCode](https://opencode.ai/docs/cli/) | `opencode run {tarea}` |
| [Ollama](https://docs.ollama.com/cli), sin Internet | `ollama run llama3.2` |

Estos tres comandos salen de su documentación y no se han probado con Órbita. Claude y Codex son los que vienen preparados.

- `{tarea}` es el sitio donde va tu mensaje. Si no lo pones, se envía por la entrada del programa.
- Si la ruta tiene espacios, ponla entre comillas: `"C:\Mis programas\ia.exe" {tarea}`.
- Órbita le recuerda los últimos mensajes en cada tarea.
- Órbita **no puede limitar** a estas IAs. Mira en su documentación qué hacen sin preguntar y evita las opciones que aprueban todo.
- No escribas claves en el comando. Usa el inicio de sesión de la propia IA.

## Que te la instale tu IA

Si ya usas Claude Code, Codex u otra parecida, pégale esto:

```text
Descarga https://github.com/yagooramos/orbita-oficinas y lee "Orbita Isometrica/README.md".
Comprueba que tengo Node.js 22 o posterior y una IA de terminal con la sesión iniciada.
Dime qué falta antes de instalar nada. Después abre la oficina y explícame cómo dar la primera tarea.
No me pidas claves ni las escribas en ningún archivo.
```

## Privacidad

- La oficina solo se puede abrir desde tu ordenador, y solo después de abrir `Orbita.cmd`. Otras webs no pueden darle órdenes.
- Las conversaciones, la sala y los ajustes se guardan en la carpeta `.orbita` de tu usuario, fuera del proyecto. No se suben a GitHub.
- Órbita no pide ni guarda claves de ninguna IA. Lo que escribes a un agente sí llega a la empresa de esa IA, igual que en la terminal.
- Para borrar todo, cierra la oficina y elimina `.orbita`. Los archivos que hayan creado los agentes están en la carpeta que elegiste.

## Si algo falla

| Qué ves | Qué hacer |
| --- | --- |
| Windows avisa de que el archivo viene de Internet | Pulsa **Más información → Ejecutar de todas formas** |
| «No encontrada» junto a una IA | Comprueba que se abre desde una terminal y pulsa **Volver a buscar**. Si acabas de instalarla, cierra y abre la oficina |
| Un mensaje de límite de uso | Es de tu cuenta de esa IA. Espera a la hora que indica o dale otra IA al agente |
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
- **Personalizar → Agentes.** Hasta 16 perfiles, con 40 animales y criaturas, los 34 personajes anteriores y 14 accesorios. **De este mundo** muestra los habitantes del paisaje y **Adaptar el equipo a este mundo** viste a todos, también a los elegidos a mano. Si faltan mesas, se monta un puesto nuevo mientras quede sitio.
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
| `npm test` | La sala, y el programa local: permisos, límites, memoria y quién puede entrar |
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
| [servidor/equipo.mjs](./servidor/equipo.mjs) | Estado, conversación, carpeta y permisos de cada agente |
| [servidor/ias.mjs](./servidor/ias.mjs) | Cómo se habla con Claude, Codex y los comandos propios |
| [src/Office.tsx](./src/Office.tsx) | Las pantallas de conversación, permisos e IAs |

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

Órbita Isométrica une la sala de [Órbita](../Orbita/) con los mundos y personajes de [Órbita Mundos](../Orbita%20Mundos/). Los fondos y las láminas de personajes proceden de [Órbita Mundos](../Orbita%20Mundos/ILUSTRACIONES.md). Los recursos y el generador de las oficinas originales conservan sus licencias y avisos en [Claude](./public/art/claude/) y [NVIDIA](./public/art/nvidia/).
