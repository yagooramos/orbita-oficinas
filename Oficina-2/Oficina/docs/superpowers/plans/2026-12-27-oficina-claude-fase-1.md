# Oficina de Claudes, fase 1: plan de implementación

> **Para agentes:** SUB-SKILL OBLIGATORIA: usa superpowers:subagent-driven-development o superpowers:executing-plans para ejecutar este plan tarea a tarea. Los pasos llevan casilla (`- [ ]`) para seguir el avance.

**Objetivo:** lanzar sesiones de Claude, conversar con ellas y responder a sus permisos, preguntas y planes desde la oficina, en Windows y en el navegador.

**Arquitectura:** el servidor local abre las sesiones propias con el Agent SDK. Sus hooks internos entregan los mismos datos que los hooks de las sesiones externas, así que **un único traductor** (`shared/hook-event.mjs`) alimenta la escena en ambos casos. El flujo de mensajes del SDK solo alimenta la conversación. Permisos, preguntas y planes, vengan de donde vengan, pasan por un único almacén.

**Tecnología:** Node 22, Express, `ws`, React 18, TypeScript, Vitest, `@anthropic-ai/claude-agent-sdk` 0.3.358, `react-markdown` 10.

**Diseño:** `docs/superpowers/specs/2026-12-27-oficina-claude-design.md`

**Repositorio:** fork de `W17ant/Claude-Office` desde `54766ef`. Las rutas son relativas a su raíz. Copiar allí el diseño y este plan en la tarea 1.

## Restricciones globales

- Node `>=22`. En Windows, la oficina no puede necesitar Git Bash ni Python para lanzar, conversar, responder ni ver sesiones externas.
- `@anthropic-ai/claude-agent-sdk` se fija en `0.3.358` exacto, sin `^`.
- El servidor escucha solo en `127.0.0.1`.
- Toda ruta que lanza, escribe, responde o lee conversaciones usa `requireUi`.
- Nada se aprueba automáticamente. Ante un fallo no hay respuesta, y nunca se concede.
- `bypassPermissions` no se ofrece, no se acepta en la API y `permissionMode` se pasa siempre de forma explícita.
- La oficina no pide, guarda ni registra credenciales, y no escribe en consola prompts, respuestas ni comandos de sesiones propias.
- El texto de una conversación nunca llega a clientes de solo lectura ni al visor LAN.
- `server/index.js` solo conecta piezas; la lógica nueva va en módulos aparte.
- Todo texto visible pasa por `t()`/`useT()`, con claves en `locales/en.json` y `locales/es.json`.
- Las respuestas se muestran sin ejecutar HTML y sin cargar imágenes remotas.
- Después de cada tarea pasan `npx tsc --noEmit -p .` y `npm test`.

## Puntos de atención

Casos que el diseño no menciona y que más probablemente molestarían a quien lo use. Cada uno tiene su prueba en la tarea indicada.

1. **Rutas de Windows** (`C:\Users\José\Mi app\login.tsx`): se muestra `login.tsx` y el proyecto `Mi app`, no la ruta entera (tareas 2 y 4).
2. **Comando muy largo en un permiso:** se ve completo; si supera el límite, la tarjeta dice que está recortado. Nunca se recorta en silencio (tareas 2 y 9).
3. **Interrumpir a Claude con una tarjeta abierta:** la tarjeta desaparece y un clic tardío no aprueba nada (tarea 5).
4. **Recargar la página a mitad de una respuesta:** el texto continúa, sin duplicarse ni perderse (tareas 6 y 8).
5. **Retomar una conversación cuya carpeta ya no existe:** mensaje claro, sin un Claude fantasma en la oficina (tarea 7).

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `spikes/fase1.mjs` | Pruebas previas en Windows (se borra en la tarea 12) |
| `shared/hook-event.mjs` | Datos de un hook → evento de la oficina. Sin red ni procesos |
| `shared/bash-signals.mjs` | Qué significa un comando (despliegue, pruebas, push…) |
| `hooks/office-hook.mjs` | Hook de sesiones externas: firma, envía, espera respuesta |
| `scripts/claude-hooks.mjs` | Instala y quita el hook en `settings.json` |
| `server/permissions.js` | Almacén único de solicitudes (se amplía) |
| `server/office-sessions/manager.js` | Vida de las sesiones propias con el SDK |
| `server/office-sessions/conversation.js` | Mensajes del SDK → elementos de conversación |
| `server/office-sessions/prefs.js` | Carpetas recientes y de confianza, sesiones abiertas |
| `server/office-sessions/routes.js` | Rutas HTTP `/office/*` |
| `src/officeSessions.ts` | Llamadas a esas rutas |
| `src/conversation.ts` | Estado de las conversaciones en la página |
| `src/components/ConversationPanel.tsx` | Conversación y cuadro de texto |
| `src/components/RequestCard.tsx` | Tarjetas de pregunta y de plan |
| `src/components/NewSessionDialog.tsx` | Nueva sesión y recientes |

---

### Task 1: pruebas previas en tu Windows

Decide si el diseño se sostiene antes de construir. La ejecuta la persona usuaria; el código es desechable.

**Archivos:** crear `spikes/fase1.mjs`, `docs/superpowers/spikes-fase-1.md`; modificar `package.json`.

**Produce:** resultado OK/FALLA de las cinco dudas de la sección 7 del diseño.

- [ ] **Paso 1:** añadir la dependencia exacta: `npm install --save-exact @anthropic-ai/claude-agent-sdk@0.3.358`.
- [ ] **Paso 2:** escribir `spikes/fase1.mjs`. Trabaja en una carpeta temporal propia, usa el modelo por defecto y, para cada prueba, imprime una línea `N OK|FALLA <motivo>`:
  1. `query()` sin clave de API responde a «Di hola»; imprime solo `apiKeySource` del mensaje `init`.
  2. `canUseTool` tarda 12 minutos en contestar a un `Write` y el archivo se crea después.
  3. Con un hook temporal `PermissionRequest` en `<temp>/.claude/settings.local.json` y `claude` abierto a mano, responder `AskUserQuestion` con `{behavior:'allow', updatedInput:{...tool_input, answers}}` y `ExitPlanMode` con `{behavior:'allow', updatedInput: tool_input}`.
  4. En modo `plan`, mostrar las claves (no los valores) de `input` cuando `canUseTool` recibe `ExitPlanMode`.
  5. Un hook de `settings.local.json` ve `AGENT_OFFICE_SESSION=1` cuando se pasa por `options.env`, y los hooks internos de `options.hooks` reciben `session_id`, `cwd` y `transcript_path`.
- [ ] **Paso 3:** ejecutar en Windows, en PowerShell: `node spikes/fase1.mjs`. Se pega la salida en `docs/superpowers/spikes-fase-1.md`.
- [ ] **Paso 4:** decidir según el resultado:

| Falla | Qué se hace |
|---|---|
| 1 | **Parar** y consultar: implicaría pagar por API |
| 2 | **Parar** y consultar: las tarjetas propias caducarían |
| 3 | Las tarjetas externas de pregunta y plan se muestran sin botones, con «responde en tu terminal» |
| 4 | El plan se toma del último texto del asistente (tarea 5) |
| 5 | `POST /event` descarta lo que traiga el id de una sesión propia (tarea 7) |

- [ ] **Paso 5:** commit `chore: pruebas previas de la fase 1`.

---

### Task 2: un único traductor de hooks, en Node

Porta `hooks/agent-tracker.py` conservando sus resultados.

**Archivos:** crear `shared/hook-event.mjs`, `shared/bash-signals.mjs`, `tests/hook-event.test.ts`; modificar `tests/hook-script.test.ts`, `server/index.js` (`NEEDS_YOU_KINDS`), `src/types.ts`.

**Produce:**
```ts
export interface HookContext {
  answerable: boolean                              // la oficina responde solicitudes
  hasQueuedPrompt(sessionId: string): boolean      // hay un prompt en cola para el Stop
  randomHex(): string                              // 32 caracteres hexadecimales
  gitBranch(cwd: string): string | null
}
export type HookMode = 'post' | 'wait' | 'claim'
export function toOfficeEvent(payload: unknown, ctx: HookContext): { event: Record<string, unknown>; mode: HookMode } | null
export const HOOK_EVENTS: readonly string[]        // los 23 de hooks/hooks.json
export const DETAIL_MAX = 20_000
// shared/bash-signals.mjs
export function classifyCommand(command: string, cwd?: string): Signal[]
```
Tipos nuevos de `kind` en `session_needs_you`: `'question'` (con `questions`) y `'plan'` (con `plan: string`), para `AskUserQuestion` y `ExitPlanMode`.

- [ ] **Paso 1:** en `tests/hook-script.test.ts`, convertir los bloques que prueban la traducción en `describe.each([['python', runPython], ['node', runNode]])`. **No se cambia ningún valor esperado**: son la prueba de equivalencia. Los que prueban el envoltorio de bash se quedan igual hasta la tarea 4.
- [ ] **Paso 2:** escribir en `tests/hook-event.test.ts` lo nuevo:
```ts
it('entiende rutas de Windows', () => {
  const r = toOfficeEvent({ hook_event_name: 'PreToolUse', session_id: 's1', cwd: 'C:\\Users\\José\\Mi app',
    tool_name: 'Edit', tool_input: { file_path: 'C:\\Users\\José\\Mi app\\src\\login.tsx' } }, ctx)
  expect(r!.event).toMatchObject({ status: 'editing login.tsx', project: 'Mi app' })
})
it('una pregunta viaja como pregunta', () => {
  const r = toOfficeEvent(permission('AskUserQuestion', { questions: QUESTIONS }), ctx)
  expect(r).toMatchObject({ mode: 'wait', event: { kind: 'question', questions: QUESTIONS } })
})
it('un plan viaja como plan', () => {
  expect(toOfficeEvent(permission('ExitPlanMode', { plan: '# Plan' }), ctx)!.event).toMatchObject({ kind: 'plan', plan: '# Plan' })
})
it('no recorta en silencio un comando largo', () => {
  const ok = toOfficeEvent(permission('Bash', { command: 'x'.repeat(5000) }), ctx)!.event
  expect(ok.detail).toHaveLength(5000); expect(ok.detailTruncated).toBeUndefined()
  const cut = toOfficeEvent(permission('Bash', { command: 'x'.repeat(DETAIL_MAX + 1) }), ctx)!.event
  expect(cut.detailTruncated).toBe(true)
})
it.each([null, 'texto', [], {}, { hook_event_name: 'Desconocido' }])('ignora %j', p => expect(toOfficeEvent(p, ctx)).toBeNull())
```
- [ ] **Paso 3:** `npx vitest run tests/hook-event.test.ts tests/hook-script.test.ts` → fallan los casos `node`.
- [ ] **Paso 4:** implementar ambos módulos. Los nombres de archivo y proyecto se obtienen separando por `/[\\/]/`. `callKey` es `sha256(nombre + '\0' + JSON con claves ordenadas)`, 16 primeros caracteres. `shared/` no lee disco: la rama y la cola llegan por `ctx`.
- [ ] **Paso 5:** añadir `'question'` y `'plan'` a `NEEDS_YOU_KINDS`; en `ingestEvent`, aceptar `questions` (1–4, textos ≤ 2.000), `plan` (≤ 40.000), `detailTruncated` y subir el límite de `detail` a `DETAIL_MAX` para `session_needs_you`. `EVENT_JSON_LIMIT` pasa a `'256kb'`.
- [ ] **Paso 6:** las mismas pruebas pasan en `python` y `node`. Commit `feat: traductor de hooks en Node`.

---

### Task 3: almacén único de solicitudes

**Archivos:** modificar `server/permissions.js`, `server/index.js` (líneas 795–925, 1943, 2199), `tests/permissions.test.ts`; crear `tests/requests.test.ts`.

**Consume:** `kind`, `questions`, `plan` y `detailTruncated` de la tarea 2.

**Produce:**
```ts
type Answer = { decision: 'allow' | 'allow-remember' | 'deny' | 'answer'; message?: string; answers?: Record<string, string> }
// campos nuevos de create(fields); por defecto kind 'permission' y origin 'external'
{ kind: 'permission'|'question'|'plan', origin: 'external'|'office', questions?, plan?, detailTruncated?,
  defaultToNo?: boolean, suppressRemember?: boolean, onSettled?: (record, answer: Answer | null) => void }
decide(id: string, answer: string | Answer): { permission } | { error, code, status? }
resolveSession(sessionId, reason, filter?)            // ignora siempre origin 'office'
settle(id: string, status: 'resolved_elsewhere'): void // retira una solicitud propia
answerFor(id): { payload: string, payloadProof: string } | null
```
`payload` es `JSON.stringify(answer)` y `payloadProof` es `HMAC-SHA256(token, 'office-answer\n' + nonce + '\n' + id + '\n' + payload)` en hexadecimal. `GET /permission/:id` devuelve ambos junto a los campos actuales. `POST /permission/:id` acepta el cuerpo `Answer`.

- [ ] **Paso 1:** escribir en `tests/requests.test.ts` estas pruebas:
  - `una solicitud de la oficina no caduca`: `origin:'office'`, avanzar 24 h con temporizadores simulados → `pending`, `deadline === null`.
  - `una pregunta exige todas las respuestas`: con dos preguntas y una respuesta → 400; con ambas → `onSettled` recibe `{decision:'answer', answers}`.
  - `una pregunta no se acepta con allow` → 400 y sigue `pending`.
  - `la respuesta libre se conserva`: `'Postgres, pero en Docker\nversión 16'` llega idéntica.
  - `denegar con motivo`: `message:'usa pnpm'` llega a `onSettled`; más de 2.000 caracteres → 400.
  - `gana la primera`: dos `decide` seguidos → 200 y 409; `onSettled` se llama una vez.
  - `allow-remember con suppressRemember` → 400.
  - `la actividad de la sesión no toca las propias`: `resolveSession` con `origin:'office'` → 0.
  - `la firma cubre el texto`: cambiar un carácter de `payload` invalida `payloadProof`.
  - `el cliente de solo lectura no ve questions, plan ni detail` (ampliar `redactPermission`).
- [ ] **Paso 2:** `npx vitest run tests/requests.test.ts` → fallan.
- [ ] **Paso 3:** implementar. El almacén nunca guarda la entrada original de la herramienta.
- [ ] **Paso 4:** que la mano no baje sola: en `armNeedsYouTimeout`, no programar nada para `permission`, `question` y `plan`. Actualizar la prueba existente de los 10 minutos; añadir `una mano de permiso sigue arriba a los 11 minutos y baja al responder`.
- [ ] **Paso 5:** `npx vitest run tests/requests.test.ts tests/permissions.test.ts tests/sessions-registry.test.ts` → pasan. Commit `feat: solicitudes con preguntas, planes y firma completa`.

---

### Task 4: hook de sesiones externas e instalador

**Archivos:** crear `hooks/office-hook.mjs`, `scripts/claude-hooks.mjs`, `tests/office-hook.test.ts`, `tests/claude-hooks.test.ts`; modificar `hooks/hooks.json`, `hooks/install-hooks.sh`, `cli/agent-office.mjs`, `scripts/doctor.mjs`, `package.json`, `tests/hook-smoke.mjs`; eliminar `hooks/agent-tracker.sh`, `hooks/agent-tracker.py`.

**Consume:** `toOfficeEvent`, `HOOK_EVENTS` (tarea 2); `payload`/`payloadProof` (tarea 3).

**Produce:**
```ts
// hooks/office-hook.mjs
export async function runHook(stdin: string, deps: { env, fetch, now, homedir, stdout(s: string): void }): Promise<void>
export function hookOutput(payload: object, answer: Answer): object | null
// scripts/claude-hooks.mjs
export function installHooks(settingsFile: string, hookPath: string, nodePath: string): { changed: boolean; backup?: string }
export function uninstallHooks(settingsFile: string): { changed: boolean; backup?: string }
```
Entrada que se instala por evento: `{ "type": "command", "command": <ruta de node>, "args": [<ruta del hook>], "timeout": 600 }`. Con `args` no interviene ninguna consola.

- [ ] **Paso 1:** pruebas de `runHook` contra un servidor HTTP falso:
  - `con AGENT_OFFICE_SESSION no hace nada`: 0 peticiones y salida vacía.
  - `servidor apagado`: termina en menos de 2 s, sin salida ni excepción.
  - `firma cada petición` con las cabeceras `X-Office-Timestamp` y `X-Office-Signature` actuales; el token no aparece en ninguna petición.
  - `payloadProof incorrecto`: sin salida.
  - `permiso`: `allow` → `{behavior:'allow'}`; `allow-remember` → con `updatedPermissions` iguales a los originales; `deny` con motivo → `{behavior:'deny', message:'usa pnpm', interrupt:false}`.
  - `pregunta` → `{behavior:'allow', updatedInput:{...tool_input, answers}}`.
  - `plan aprobado` → `{behavior:'allow', updatedInput: tool_input}`; `seguir planificando` → `deny` con el comentario.
  - `prompt en cola` (`claim`): conserva la salida `{"decision":"block","reason":…}` y su comprobación actual.
- [ ] **Paso 2:** pruebas del instalador: conserva hooks y ajustes ajenos; ejecutarlo dos veces no duplica; reapunta una instalación movida; **sustituye las entradas antiguas de `agent-tracker.sh`**; crea copia de seguridad; un JSON inválido se rechaza sin tocar el archivo; desinstalar solo quita lo suyo; funciona con `C:\Users\José\Mi app\hooks\office-hook.mjs`.
- [ ] **Paso 3:** `npx vitest run tests/office-hook.test.ts tests/claude-hooks.test.ts` → fallan.
- [ ] **Paso 4:** implementar. El sondeo dura como máximo 10 minutos y usa los límites actuales (20 s por petición más 5 s de margen).
- [ ] **Paso 5:** conectar: `npm run install-hooks` y `uninstall-hooks` llaman a `scripts/claude-hooks.mjs`. `install-hooks.sh` queda solo para `--tool` y `--status-line-only`. `doctor` comprueba el hook nuevo y no exige bash, Python ni curl. `HOOK_FILES` del CLI incluye el hook y los dos módulos de `shared/`.
- [ ] **Paso 6:** borrar el rastreador antiguo. En `tests/hook-script.test.ts`, dejar solo la variante `node` y quitar los bloques del envoltorio ya cubiertos en `office-hook.test.ts`.
- [ ] **Paso 7:** `npm test` y `node tests/hook-smoke.mjs` → pasan. Commit `feat: hook e instalador en Node, sin bash ni Python`.

---

### Task 5: gestor de sesiones propias

**Archivos:** crear `server/office-sessions/manager.js`, `tests/helpers/fake-sdk.ts`, `tests/office-manager.test.ts`.

**Consume:** almacén (tarea 3), `HOOK_EVENTS` (tarea 2).

**Produce:**
```ts
type Mode = 'ask' | 'edits' | 'plan' | 'auto'          // default | acceptEdits | plan | auto
interface OfficeSession { sessionId; cwd; title?; model?; mode: Mode; state: 'starting'|'running'|'idle'|'closed'|'failed'; apiKeySource?: string }
createSessionManager({ query, store, onHook(payload), onMessage(sessionId, sdkMessage), onChange(session), env, now, uuid }): {
  start({ cwd, prompt, model?, mode?, resume?, fork? }): OfficeSession
  send(sessionId, text): { id: string; queued: boolean }
  interrupt(sessionId): Promise<void>
  setMode(sessionId, mode): Promise<void>
  close(sessionId): Promise<void>
  get(sessionId): OfficeSession | undefined
  list(): OfficeSession[]
  models(): ModelInfo[]
  shutdown(): Promise<void>
}
```
Opciones que recibe `query()`:

| Opción | Valor |
|---|---|
| `prompt` | Flujo abierto mientras viva la sesión; cada mensaje lleva `uuid` |
| `sessionId` | UUID nuevo, salvo al continuar (`resume`); con `fork`, `resume` + `forkSession: true` + UUID nuevo |
| `systemPrompt` | `{ type: 'preset', preset: 'claude_code' }` |
| `settingSources` | Se omite: carga usuario, proyecto y local, como la terminal |
| `includePartialMessages` | `true` |
| `env` | `{ ...env, AGENT_OFFICE_SESSION: '1', CLAUDE_AGENT_SDK_CLIENT_APP: 'oficina-claudes' }` |
| `hooks` | `HOOK_EVENTS` menos `PermissionRequest` y `Notification`; cada uno llama a `onHook` y devuelve `{}` |
| `canUseTool` | Crea la solicitud en el almacén y espera a `onSettled` |

- [ ] **Paso 1:** `fake-sdk.ts` ofrece `fakeQuery()`, que registra opciones y mensajes enviados y permite emitir mensajes, invocar hooks, pedir permisos y fallar.
- [ ] **Paso 2:** pruebas:
  - `nunca omite permissionMode ni acepta bypassPermissions`.
  - `permitir devuelve allow`, y `permitir siempre` devuelve las `suggestions` **originales** del SDK, no las recortadas para la pantalla.
  - `pregunta`: `updatedInput` lleva `answers`; varias opciones se unen con `', '`.
  - `plan`: aprobar → `allow`; seguir → `deny` con el comentario o, si está vacío, `'Sigue planificando.'`.
  - `traslada defaultToNo y suppressAlwaysAllowRule` a la solicitud.
  - `interrumpir retira la tarjeta`: al abortar `signal`, la solicitud pasa a `resolved_elsewhere`, `canUseTool` devuelve `deny` y un `decide` posterior da 409.
  - `cerrar con solicitudes pendientes` las retira todas y devuelve `deny`.
  - `si el almacén lanza, el resultado es deny`.
  - `escribir mientras trabaja` → `queued: true`; en reposo → `false`.
  - `dos sesiones no se mezclan`.
  - `si el flujo termina con error`, `state` es `failed` y se retiran sus solicitudes.
- [ ] **Paso 3:** `npx vitest run tests/office-manager.test.ts` → fallan.
- [ ] **Paso 4:** implementar.
- [ ] **Paso 5:** el mismo comando → pasan. Commit `feat: gestor de sesiones con el Agent SDK`.

---

### Task 6: conversación

**Archivos:** crear `server/office-sessions/conversation.js`, `tests/office-conversation.test.ts`.

**Produce:**
```ts
type ConversationItem =
  | { kind: 'user'; id; text; at; queued?: boolean }
  | { kind: 'assistant'; id; text; at; done: boolean }
  | { kind: 'tool'; id; name; summary; detail?; status: 'running'|'ok'|'failed'|'denied'; output?; at }
  | { kind: 'notice'; id; level: 'info'|'error'; code: NoticeCode; text?; at }
type NoticeCode = 'login' | 'limit' | 'billing' | 'overloaded' | 'crashed' | 'interrupted' | 'compacted' | 'api-key' | 'error'
createConversation({ sessionId, publish(event), now }): {
  accept(sdkMessage): void
  userSent(id, text, queued): void
  loadHistory(messages: SessionMessage[]): void
  items(): ConversationItem[]
}
```
Eventos por WebSocket, solo para clientes de confianza: `{ type:'conversation_item', sessionId, item }` (inserta o reemplaza por `id`) y `{ type:'conversation_delta', sessionId, id, text, offset }`, agrupado cada 50 ms. `offset` es la longitud del texto antes del fragmento.

- [ ] **Paso 1:** pruebas:
  - Un texto por fragmentos termina en **un solo** elemento, igual al mensaje final.
  - `items()` a mitad de respuesta contiene lo recibido hasta ese momento con `done: false`.
  - Una herramienta pasa de `running` a `ok`, `failed` o `denied`; `output` se corta a 4.000 caracteres con aviso visible.
  - Los mensajes con `parent_tool_use_id` no entran en la conversación principal.
  - `queued` se quita cuando un mensaje cita su `user_message_uuid(s)` o la sesión queda en reposo.
  - Errores: `authentication_failed` → `login`; `rate_limit` → `limit`; `billing_error` → `billing`; `overloaded` → `overloaded`; fin inesperado → `crashed`; los demás → `error`.
  - `apiKeySource: 'ANTHROPIC_API_KEY'` en `init` → aviso `api-key`, una sola vez.
  - El historial no muestra mensajes sintéticos ni resultados de herramientas como si los hubieras escrito tú.
- [ ] **Paso 2:** `npx vitest run tests/office-conversation.test.ts` → fallan.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** el mismo comando → pasan. Commit `feat: conversación a partir del SDK`.

---

### Task 7: rutas, preferencias y conexión con la oficina

**Archivos:** crear `server/office-sessions/prefs.js`, `server/office-sessions/routes.js`, `tests/office-routes.test.ts`; modificar `server/index.js`, `tests/websocket.test.ts`, `tests/lan.test.ts`.

**Consume:** tareas 2, 3, 5 y 6. Del SDK: `listSessions`, `getSessionInfo`, `getSessionMessages`.

**Produce:** `mountOfficeSessions(app, { requireUi, manager, prefs, sdk, broadcast })`, y estas rutas:

| Ruta | Resultado |
|---|---|
| `POST /office/sessions` `{cwd, prompt, model?, mode?, resume?, fork?, trust?}` | 201 `{sessionId, sharedFolder: boolean}` |
| `GET /office/sessions` | `{sessions, recentFolders, models}` |
| `GET /office/recent` | Hasta 50 `{sessionId, title, cwd, lastModified, folderExists}` que no estén abiertas |
| `GET /office/sessions/:id/conversation` | `{items}` |
| `POST /office/sessions/:id/messages` `{text}` | `{id, queued}` |
| `POST /office/sessions/:id/interrupt` | 204 |
| `POST /office/sessions/:id/mode` `{mode}` | 204 |
| `DELETE /office/sessions/:id` | 204 |

Errores `{error: <código>}`: 400 `folder-missing`, `empty-prompt`, `too-long` (más de 100.000 caracteres), `bad-mode`; 404 `unknown-session`; 409 `untrusted-folder` (falta `trust: true`) y `session-open` (se intenta continuar una externa aún abierta sin `fork`).

Preferencias en `<AGENT_OFFICE_HOME>/office-sessions.json`: `{ recentFolders: string[≤12], trustedFolders: string[], open: {sessionId, cwd, mode, model?}[], models: ModelInfo[] }`.

- [ ] **Paso 1:** pruebas, con el SDK simulado:
  - Cada ruta sin clave de interfaz → 401 y ninguna sesión lanzada.
  - Carpeta nueva → 409; con `trust` → 201 y queda recordada. La confianza no se extiende a otras carpetas. En Windows se compara sin distinguir mayúsculas.
  - `retomar con carpeta inexistente` → 400 `folder-missing`, y `GET /sessions` no gana ninguna sesión.
  - Al retomar, `GET …/conversation` devuelve el historial anterior.
  - Segunda sesión en la misma carpeta → `sharedFolder: true`.
  - Continuar una externa abierta → 409; con `fork` → 201 con otro id.
  - Archivo de preferencias corrupto → arranca vacío y conserva el dañado como `.corrupt`.
  - Tras reiniciar, las sesiones que estaban abiertas salen en `/office/recent` y **ninguna se relanza**.
  - Una sesión propia aparece **una vez** en `GET /sessions`, con `origin: 'office'`, aunque también esté en el registro de Claude Code.
  - Un hook interno `PreToolUse` mueve la escena igual que `POST /event`.
  - `@proyecto texto` en el chat general, si es una sesión propia, llega a `manager.send`.
  - `conversation_item` y `conversation_delta` no llegan a clientes de solo lectura ni al visor LAN.
  - La consola no contiene el texto de un prompt marcado (`SECRETO-123`).
- [ ] **Paso 2:** `npx vitest run tests/office-routes.test.ts` → fallan.
- [ ] **Paso 3:** implementar. Las rutas `/office/*` usan su propio lector JSON de `1mb`. En `redactForReadOnly`, los dos eventos nuevos devuelven `null`. `broadcast` no registra `conversation_delta`.
- [ ] **Paso 4:** al parar el servidor, llamar a `manager.shutdown()`. Añadir prueba de que cierra todas las sesiones.
- [ ] **Paso 5:** `npx vitest run tests/office-routes.test.ts tests/websocket.test.ts tests/lan.test.ts` → pasan. Commit `feat: sesiones propias en el servidor`.

---

### Task 8: panel de conversación

**Archivos:** crear `src/officeSessions.ts`, `src/conversation.ts`, `src/components/ConversationPanel.tsx`, `src/styles/conversation.css`, `tests/conversation-state.test.ts`, `tests/conversation-panel.test.ts`; modificar `src/App.tsx`, `src/hooks/useAgentSocket.ts`, `src/types.ts`, `locales/en.json`, `locales/es.json`, `tests/hardcoded-strings.test.ts`, `package.json`.

**Consume:** rutas de la tarea 7 y eventos de la tarea 6.

**Produce:**
```ts
reduceConversation(state: ConversationState, action): ConversationState   // por sessionId
<ConversationPanel session items requests expanded onExpand onClose onSend onInterrupt onMode onDismiss onResume readOnly />
```
`onClose` cierra el panel; `onDismiss` despide al Claude (`DELETE`).

- [ ] **Paso 1:** pruebas de estado: inserta y reemplaza por `id`; un fragmento con `offset` ya cubierto no duplica texto; uno con hueco marca `stale` y vuelve a pedir la conversación; reconectar a mitad de respuesta termina con el texto íntegro.
- [ ] **Paso 2:** pruebas del panel con `renderToStaticMarkup`: `<script>` y `<img src="https://…">` salen como texto o enlace, nunca como elemento; los bloques de código se conservan; las herramientas salen plegadas; un mensaje en cola lo indica; una sesión `failed` explica la causa y ofrece *Retomar*; con `readOnly` no hay cuadro de texto ni botones.
- [ ] **Paso 3:** `npx vitest run tests/conversation-state.test.ts tests/conversation-panel.test.ts` → fallan.
- [ ] **Paso 4:** `npm install react-markdown@^10 remark-gfm@^4` e implementar:
  - Ocupa `.chat-column` en lugar de `SlackChat`; ampliado cubre la escena, con los medidores ocultos.
  - Intro envía; Mayús+Intro hace salto de línea; el borrador se conserva por sesión al cambiar de Claude.
  - Baja solo si ya estabas al final.
  - *Despedir* pide confirmación si está trabajando.
  - Los enlaces abren aparte con `rel="noreferrer noopener"`.
- [ ] **Paso 5:** en `App.tsx`, clic en el Claude de una sesión propia, o en su pastilla, abre la conversación. Los ayudantes y las externas siguen abriendo la ficha actual.
- [ ] **Paso 6:** las pruebas pasan y `npm run build` termina. Commit `feat: conversación en la oficina`.

---

### Task 9: globos y tarjetas

**Archivos:** crear `src/components/RequestCard.tsx`, `tests/request-card.test.ts`; modificar `src/permissions.ts`, `src/components/PermissionCard.tsx`, `src/mainState.ts` (`needsYouBadge`), `src/components/Character.tsx`, `src/styles/permission.css`, `src/types.ts`, ambos idiomas.

**Consume:** `Answer` y campos nuevos de la tarea 3.

**Produce:** `answerRequest(id: string, answer: Answer): Promise<boolean>`, que sustituye a `answerPermission`.

- [ ] **Paso 1:** pruebas:
  - `needsYouBadge`: `permission` → `!`; `question` → `?`; `plan` → `? plan`.
  - Pregunta: *Responder* está desactivado hasta contestarlas todas; la respuesta libre cuenta; la selección múltiple devuelve `'A, B'`.
  - Plan: *Aprobar* y *Seguir planificando* con comentario.
  - Permiso: *Permitir siempre* desaparece con `suppressRemember`; con `defaultToNo` la tecla `y` no hace nada; `detailTruncated` muestra el aviso.
  - Una solicitud sin `deadline` no enseña barra de tiempo.
  - Una externa caducada sigue visible con «responde en tu terminal», sin botones, hasta que la sesión deja de esperar.
  - Un fallo de envío reactiva los botones y conserva lo escrito.
- [ ] **Paso 2:** `npx vitest run tests/request-card.test.ts` → fallan.
- [ ] **Paso 3:** implementar. Las tarjetas de sesiones propias salen dentro de su conversación si está abierta; si no, en la pila actual. Clic en el globo abre la conversación o, si es externa, enfoca su tarjeta.
- [ ] **Paso 4:** `npx vitest run tests/request-card.test.ts tests/permissions-ui.test.ts tests/mainState.test.ts` → pasan. Commit `feat: responder permisos, preguntas y planes`.

---

### Task 10: nueva sesión, recientes y sesiones externas

**Archivos:** crear `src/components/NewSessionDialog.tsx`, `tests/new-session-dialog.test.ts`; modificar `src/App.tsx`, `src/components/SessionStrip.tsx`, `src/components/AgentCard.tsx`, `src/styles/strip.css`, ambos idiomas.

**Consume:** `src/officeSessions.ts` (tarea 8).

- [ ] **Paso 1:** pruebas:
  - Los cuatro modos, con *Preguntar* marcado; ninguno se salta los permisos.
  - Las carpetas recientes salen primero y se puede escribir una ruta.
  - `untrusted-folder` muestra la pregunta de confianza con la ruta completa y **no** reenvía hasta aceptar.
  - `folder-missing` conserva la tarea escrita.
  - Una reciente sin carpeta sale desactivada, con el motivo.
  - `sharedFolder` muestra el aviso sin impedir continuar.
  - Las externas llevan la marca «externa»; su ficha ofrece *Traer una copia* si están abiertas y *Continuar aquí* si están cerradas.
- [ ] **Paso 2:** `npx vitest run tests/new-session-dialog.test.ts` → fallan.
- [ ] **Paso 3:** implementar. El navegador no puede dar rutas del disco: se escriben o se eligen de las recientes. El selector de carpetas nativo llega con la app de la fase 2.
- [ ] **Paso 4:** `npx vitest run tests/new-session-dialog.test.ts tests/session-strip.test.ts tests/inspector-ui.test.ts` → pasan. Commit `feat: lanzar, retomar y traer sesiones`.

---

### Task 11: retirar *The Office* del código

**Archivos:** eliminar `public/sprites/office/characters/`, `public/sprites/office/props/` y las imágenes de esos personajes en `docs/images/`, después de comprobar en `NOTICE.md` y con `grep` que ninguna la usa el tema normal; modificar `src/theme.ts`, los usos que señale `grep -rniE "dunder|michael|schrute|the-office" src shared scripts locales tests`, `README.md`, `NOTICE.md`.

- [ ] **Paso 1:** añadir a `tests/theme.test.ts` una prueba que recorra `src`, `shared`, `locales` y `public` y falle si queda alguno de esos nombres.
- [ ] **Paso 2:** `npx vitest run tests/theme.test.ts` → falla.
- [ ] **Paso 3:** retirar el tema, su comando y sus textos en todos los idiomas; quien lo tuviera guardado en `localStorage` pasa al tema normal.
- [ ] **Paso 4:** `npm test`, `npm run check-assets` y `npm run build` pasan. Commit `chore: retirar material de The Office`.

El historial de git del fork seguirá conteniendo esos archivos, porque vienen del original.

---

### Task 12: Windows, documentación y prueba final

**Archivos:** modificar `.github/workflows/ci.yml`, `README.md`, `docs/reference.md`; eliminar `spikes/`.

- [ ] **Paso 1:** añadir a CI un trabajo `windows-latest` con `npm ci`, `npm run build`, `node tests/hook-smoke.mjs` y las pruebas nuevas: `hook-event`, `office-hook`, `claude-hooks`, `requests`, `office-manager`, `office-conversation`, `office-routes`. La prueba de humo se ejecuta con un `PATH` sin bash ni Python.
- [ ] **Paso 2:** escribir en el README la guía de Windows, en español: requisitos, instalar hooks, arrancar (`npm run build`, `npm run server`, `npm run open`), desinstalar y limitaciones conocidas: sin línea de estado, sin respuestas automáticas del chat general y sin notificaciones de escritorio hasta la fase 2.
- [ ] **Paso 3:** CI pasa en Linux, macOS y Windows. Commit `docs: guía de Windows`.
- [ ] **Paso 4:** la persona usuaria comprueba en su Windows y anota el resultado:
  1. Dos sesiones en carpetas distintas, conversando con ambas.
  2. Responder un permiso, una pregunta con texto libre y un plan desde el globo.
  3. Un ayudante aparece y se va.
  4. Una sesión de la terminal aparece una sola vez y se responde su permiso.
  5. Reiniciar la oficina y retomar una conversación.
  6. Interrumpir a Claude con una tarjeta abierta: desaparece y nada se ejecuta.

La fase 1 no está terminada hasta que ese paso esté hecho.
