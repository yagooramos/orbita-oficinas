# Pruebas previas de la fase 1

Script: `spikes/fase1.mjs`, ya retirado (está en el commit `bb45bbd`). SDK 0.3.358.

## En Linux, con una API simulada

Usa el SDK y Claude Code 2.1.358 reales; solo las respuestas del modelo son simuladas. Demuestra cómo se comporta el programa, **no** que el inicio de sesión de la persona usuaria sirva, ni nada propio de Windows.

| Duda del diseño | Resultado |
|---|---|
| 1. Inicio de sesión de Claude Code | No se puede comprobar aquí |
| 2. El permiso espera sin caducar | OK: esperó 12 minutos y después se ejecutó |
| 3. Responder desde fuera a una sesión de terminal | OK: pregunta con texto libre, plan y permiso |
| 4. El plan llega con la solicitud | OK: campos `plan` y `planFilePath` |
| 5. La marca llega a los hooks externos | OK. Los hooks internos traen `session_id`, `cwd` y `transcript_path` |

Observación: al abrir una carpeta nueva, Claude Code marca «No, exit» por defecto en la pregunta de confianza.

## En Windows

Ejecutado por la persona usuaria el 2026-12-27:

```
win32 10.0.26300, Node v26.15.0, clave de API en el entorno: no
1 OK responde con tu inicio de sesión (origen: none)
2 OK el permiso esperó y después se creó el archivo
5 OK hook en Windows con la marca de la oficina (ejecuciones: 1)
Claude Code 2.1.358 (Claude Code) (el del SDK), avisos recibidos: 14
3a OK pregunta respondida desde fuera
3b OK plan aprobado desde fuera
3c OK archivo creado después de aprobar
```

Decisión: el diseño se mantiene. `apiKeySource: none` significa que se usa el inicio de sesión de Claude Code.

No había ningún `claude.exe` en el PATH, así que la prueba de terminal usó el que trae el SDK.
