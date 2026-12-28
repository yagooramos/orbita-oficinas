# Oficina de Claudes: diseño

Fecha: 27-12-2026 · Estado: pendiente de aprobación
Base: fork de [W17ant/Claude-Office](https://github.com/W17ant/Claude-Office), commit `54766ef`

Las decisiones marcadas **[tuya]** las tomaste tú. Las marcadas **[propuesta]** son mías y puedes cambiarlas.

## 1. Qué construimos y por qué

Una oficina en pixel art isométrico que sustituye a la terminal de Claude Code. Cada Claude trabaja en su escritorio y se ve en qué está. Cuando te necesita, aparece un globo y le respondes ahí mismo.

El objetivo es que puedas trabajar un día entero con Claude sin abrir una terminal.

### Objetivos

1. Lanzar sesiones, escribirles y leer sus respuestas desde la oficina. **[tuya]**
2. Ver de un vistazo quién trabaja, quién ha terminado y quién te necesita.
3. Permitir o denegar permisos, responder preguntas y aprobar planes desde el globo. **[tuya]**
4. Ver todas las sesiones de tu ordenador y sus subagentes, también las abiertas fuera. **[tuya]**
5. Funcionar en Windows como app de escritorio, con ventana flotante. **[tuya]**
6. Avisarte en el móvil. **[tuya]**

### Fuera de alcance

- Sesiones en la nube o en otros ordenadores.
- Varios usuarios.
- Una terminal integrada.
- Worktrees de git automáticos, gestión de issues o de pull requests.
- Otras herramientas (Codex, Gemini…). Lo que ya trae el proyecto base se queda como está.

### Sería un fracaso si

- Un permiso se concediera sin que tú lo pulsaras.
- Un aviso se perdiera sin que te enteraras.
- Tuvieras que volver a la terminal para algo cotidiano.

## 2. Cómo se verá

```
┌ Oficina ───────────────────────────────────────────────── _ □ x ┐
│ [api-tienda ●] [web ✋] [docs zZ]            [+ Nueva sesión]   │
├──────────────────────────────────────┬──────────────────────────┤
│                                      │ web · te necesita     ⤢  │
│     (…)            ( ? )             │ Tú: añade un login       │
│   [Claude]       [Claude] ◀── clic   │ Claude: He revisado…     │
│    api-tienda      web               │  ▸ Leyó 4 archivos       │
│                                      │  ▸ Editó login.tsx       │
│          zZ                          │ ┌ Pregunta ────────────┐ │
│       [Claude]     [ayudante]        │ │ ¿Qué proveedor uso?  │ │
│         docs        de web           │ │ ( ) Google           │ │
│                                      │ │ ( ) Correo           │ │
│                                      │ │ [Otra respuesta…   ] │ │
│                                      │ │           [Responder]│ │
│                                      │ └──────────────────────┘ │
│                                      │ [Escribe a Claude…  ] ■  │
└──────────────────────────────────────┴──────────────────────────┘
```

- **Escena:** la de Claude Office, sin cambios de estilo.
- **Conversación:** clic en un Claude y su charla ocupa la columna derecha, donde hoy está el chat general. `⤢` la amplía sobre la escena para leer respuestas largas. Al cerrarla vuelve el chat general.
- **Respuestas:** se escriben en directo, con formato y bloques de código. Las herramientas salen resumidas en una línea que se despliega.
- **`■`** interrumpe a Claude.

### Estados

| Estado | Qué se ve |
|---|---|
| Trabajando | Teclea; un texto corto dice qué hace |
| Necesita permiso | Globo `!`, sonido y pastilla ámbar |
| Tiene una pregunta | Globo `?`, sonido y pastilla ámbar |
| Plan listo | Globo `?` con el texto «plan» |
| Ha terminado | Aviso suave; se duerme si pasa un rato |
| Error | Distintivo rojo; la conversación explica qué pasó |

El globo permanece hasta que respondas, o hasta que la solicitud deje de existir.

## 3. Cómo se usa

**Nueva sesión.** Eliges carpeta (las recientes salen primero), escribes la tarea y, si quieres, modelo y modo. Un Claude entra y se sienta.

- Modos: *Preguntar* (por defecto), *Aceptar ediciones*, *Planificar* y *Automático*. El modo que se salta todos los permisos no se ofrece. **[propuesta]**
- La primera vez que usas una carpeta, la oficina pregunta si confías en ella: su configuración puede ejecutar comandos sin preguntar. **[propuesta]**
- Si ya hay otra sesión activa en esa carpeta, avisa de que pueden pisarse los cambios. No lo impide.

**Permiso.** La tarjeta muestra qué quiere hacer y el comando o archivo completo: *Permitir*, *Permitir siempre* o *Denegar* con un motivo opcional. *Permitir siempre* solo aparece cuando Claude Code lo ofrece. Los casos que Claude Code marca como delicados no se pueden aceptar con una sola tecla.

**Pregunta.** Muestra de una a cuatro preguntas con sus opciones, selección múltiple cuando corresponde y siempre una respuesta libre.

**Plan.** Muestra el plan con *Aprobar* y *Seguir planificando*, que admite comentarios.

**Escribir mientras trabaja.** El mensaje queda en cola, visible, y se entrega cuando Claude pueda leerlo.

**Cerrar.** Despides a un Claude y sale por la puerta. Su conversación se conserva y puedes retomarla desde *Recientes*.

### Sesiones abiertas fuera de la oficina

Se ven igual, con una marca de «externa».

| Acción | Externa abierta | Externa cerrada |
|---|---|---|
| Ver qué hace | Sí | — |
| Responder permisos | Sí | — |
| Responder preguntas y planes | Sí, pendiente de la prueba 3 de la sección 7 | — |
| Escribirle un prompt | No si está inactiva: Claude Code no lo permite desde fuera | — |
| Traerla a la oficina | Como copia; la original sigue en su terminal | Sí, continúa la misma conversación |

- También puedes contestar en su terminal: vale la primera respuesta y la oficina retira la tarjeta.
- La oficina puede responderles durante un máximo de 10 minutos por solicitud. Después, la tarjeta indica que hay que contestar en la terminal.

## 4. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Chat propio con el Agent SDK** ✅ **[tuya]** | Permisos, preguntas y planes llegan por una vía oficial y estructurada. Sin bash | Hay que construir el chat; algunos comandos de la terminal no estarán |
| B. Terminal integrada | Todas las funciones de Claude Code | Sigue siendo una terminal; responder desde el globo depende solo de hooks |

## 5. Cómo funciona por dentro

```
                       ┌──────── Servidor local (Node, 127.0.0.1) ────────┐
Sesiones de la oficina │ Gestor de sesiones ─┐                            │
   (Agent SDK) ◀──────▶│                     ├─▶ Eventos ─▶ WebSocket ────┼─▶ Oficina
Sesiones externas ◀───▶│ Hook en Node ───────┘   Solicitudes pendientes   │   (React)
   (hooks)             │                              └─▶ Avisos ─────────┼─▶ PC / móvil
                       └──────────────────────────────────────────────────┘
```

**Regla central:** las sesiones de la oficina se traducen a los mismos eventos que ya usan las externas. Así la escena, los sonidos y los subagentes existentes funcionan sin reescribirse.

### Piezas

| Pieza | Responsabilidad |
|---|---|
| **Gestor de sesiones** (nuevo) | Abre, escribe, interrumpe, cierra y retoma sesiones con el SDK. No sabe nada de la interfaz |
| **Traductor** (nuevo) | Convierte mensajes del SDK en eventos de la oficina y de la conversación |
| **Solicitudes pendientes** (amplía `server/permissions.js`) | Lista única de permisos, preguntas y planes, sea cual sea el origen. Cada una se resuelve una sola vez |
| **Hook en Node** (sustituye a los scripts de bash y Python para Claude Code) | Informa de las sesiones externas y espera tu respuesta |
| **Conversación** (nuevo, interfaz) | Mensajes, tarjetas y cuadro de texto |
| **Avisos** (amplía lo existente) | Decide si avisa en el PC o en el móvil |

`server/index.js` ya tiene unas 5.100 líneas: las piezas nuevas van en módulos aparte y ahí solo se conectan.

### Decisiones técnicas **[propuesta]**

- **SDK:** `@anthropic-ai/claude-agent-sdk`, con versión fija (revisada: 0.3.358). Incluye su propio Claude Code para Windows.
- **Tu configuración:** se carga la habitual (usuario, proyecto y local), para que CLAUDE.md, MCP y permisos se comporten como en la terminal.
- **Sin duplicados:** esa configuración incluye los hooks de la oficina. Las sesiones propias llevan una marca en su entorno y el hook, al verla, termina sin hacer nada.
- **Historial:** se lee del que ya guarda Claude Code. La oficina no crea otra copia; solo recuerda qué sesiones tenía abiertas, las carpetas recientes y las de confianza.
- **Por qué no hooks HTTP directos:** evitarían el script, pero entregarían la clave a cualquier programa que ocupara el puerto. El hook actual firma los mensajes y comprueba la respuesta; el nuevo conserva esa garantía.
- **Cuenta:** usa el inicio de sesión que ya tienes en Claude Code. La oficina no pide ni guarda credenciales. Si detecta `ANTHROPIC_API_KEY`, avisa, porque el uso podría facturarse por API y no contar en tu plan.

### Seguridad

- El servidor sigue escuchando solo en `127.0.0.1`.
- Lanzar, escribir y responder equivale a ejecutar código en tu PC: esas acciones exigen la clave de la interfaz que ya usa el proyecto.
- Las respuestas a sesiones externas van firmadas **completas**, no solo la palabra «permitir», porque ahora incluyen texto.
- Nada se aprueba automáticamente. Si la oficina falla, no hay respuesta y la solicitud no se concede.

### Cuando algo falla

| Situación | Qué ocurre |
|---|---|
| Se cierra la ventana (fase 2) | La oficina sigue en la bandeja y los Claudes trabajando |
| Sales de la app con Claudes trabajando | Pide confirmación; al volver se pueden retomar |
| La sesión se corta | Distintivo de error y botón *Retomar* |
| El servidor se reinicia | Las sesiones propias aparecen en *Recientes*; no se relanzan solas |
| Sin sesión iniciada o límite agotado | La conversación lo explica con la causa |
| Respondes en dos sitios a la vez | Gana la primera; la otra tarjeta dice que ya estaba respondida |
| La oficina no está abierta | Las sesiones externas funcionan como siempre en su terminal |

## 6. Orden de construcción

Cada fase se puede usar por sí sola y tendrá su propio plan.

### Fase 1: trabajar desde la oficina, en Windows

Pruebas previas (sección 7), sesiones propias, conversación, permisos, preguntas, planes, hook en Node y sesiones externas. Se usa en el navegador.

**Terminada cuando**, en tu Windows y sin que la oficina necesite Git Bash ni Python:

1. Lanzas dos sesiones en carpetas distintas y conversas con ambas.
2. Respondes desde el globo a un permiso, una pregunta con texto libre y un plan.
3. Un subagente aparece y se va.
4. Una sesión abierta en tu terminal aparece una sola vez y respondes su permiso.
5. Reinicias la oficina y retomas una conversación.

### Fase 2: app de escritorio

Instalador, bandeja, ventana flotante, sonido y notificaciones de Windows.

- **Actualizaciones desactivadas.** La app original se actualiza desde el repositorio de W17ant y sustituiría la tuya. Se apagan, y se cambian el nombre y el identificador para que ambas puedan convivir. **[propuesta]**
- La ventana flotante muestra la escena y los globos; al pulsar uno abre su tarjeta.
- El instalador no estará firmado, así que Windows mostrará una advertencia la primera vez.

### Fase 3: móvil

- **Acceso:** la oficina se abre en el teléfono mediante Tailscale, que el proyecto ya admite. Requiere instalarlo en el PC y en el móvil.
- **Aviso:** notificación web, solo con el proyecto y «te necesita». Nunca comandos, código ni preguntas. En iPhone hay que añadir antes la oficina a la pantalla de inicio.
- **Cuándo:** si la solicitud sigue pendiente tras 30 segundos y no tienes la oficina en primer plano. Ajustable. **[propuesta]**
- **Desde el móvil** puedes responder, conversar y lanzar sesiones en carpetas de confianza, pero no añadir carpetas nuevas. **[propuesta]**
- El PC debe estar encendido.

## 7. Qué hay que probar antes de construir

Este diseño sale de leer el código y los tipos del SDK; no se ha ejecutado nada. La fase 1 empieza con pruebas pequeñas y desechables en tu Windows:

| # | Duda | Si falla |
|---|---|---|
| 1 | El SDK usa tu inicio de sesión de Claude Code | Clave de API; lo hablamos antes de seguir |
| 2 | En una sesión propia, una solicitud espera sin límite a que respondas | Se vuelve a plantear al retomar la sesión |
| 3 | El hook puede responder preguntas y planes de sesiones externas | Se muestran, y se responden en su terminal |
| 4 | El texto del plan llega con la solicitud de aprobación | Se toma del último mensaje de Claude |
| 5 | La marca de entorno llega a los hooks y evita duplicados | Se descartan por identificador de sesión |

## 8. Pruebas

- **Automáticas:** con un SDK simulado, sin gastar tu plan. Cubren el traductor, que cada solicitud se resuelva una sola vez, respuestas simultáneas, cortes, duplicados, firmas y acceso sin clave. Se mantienen las pruebas actuales del proyecto.
- **En Windows:** se ejecutan también en una máquina Windows de GitHub Actions.
- **Manuales:** la lista de la fase 1 se comprueba en tu PC. El desarrollo se hace en Linux y ahí no se puede confirmar la experiencia real en Windows.

## 9. Licencias

- El código base es MIT: se conserva su aviso.
- Los personajes y objetos de *The Office* quedan fuera de esa licencia. El fork los elimina, porque un fork público también los redistribuye. **[propuesta]**
- El Agent SDK tiene sus propias condiciones. El diseño es para uso personal con tu cuenta; si lo ofreces a otros, Anthropic indica usar claves de API.

## 10. Queda a criterio de quien lo construya

Nombres de módulos y rutas, formato exacto de los mensajes internos, biblioteca para mostrar el formato de texto (siempre sin ejecutar HTML de las respuestas), textos y animaciones menores.
