# Sesiones en Órbita Isométrica

**Estado:** hecho. Sustituye la parte de «seis agentes fijos que se preparan uno a uno» de [la oficina real](./2026-12-28-oficina-real-design.md).

## Por qué

La primera versión real obligaba a preparar cada agente y a hablarle en una ventana encima de la sala. Se prefirió cómo trabajaban las oficinas originales de Claude y NVIDIA: la sala empieza vacía, abres una sesión en una carpeta y alguien entra a trabajar.

## Qué hace

- Una sesión es una IA trabajando en una carpeta. Quien la atiende entra por la puerta, se sienta, lleva el nombre de la carpeta y se marcha al despedirlo.
- El diseño de la sala decide el aspecto y el puesto. La sesión solo lo ocupa: nunca cambia el diseño guardado.
- La conversación ocupa la columna derecha, y se puede ampliar. La sala sigue a la vista.
- Permisos, preguntas y planes salen en tres sitios: un globo, una línea abajo a la derecha y la conversación. Si la conversación está abierta, no se repiten abajo.
- Modos: preguntar, aceptar ediciones, planificar y, en Claude, automático. No hay ninguno que se salte todos los permisos. Cada sesión nueva empieza en el más prudente.
- Las terminales de Claude Code se ven si la persona lo activa con un botón.

## Cómo

Claude se dirige por su protocolo de control en JSON. El agente de NVIDIA y las IAs por turnos (Codex y comandos) cuentan lo que hacen con los mismos mensajes, así que sesiones, conversación y peticiones son un solo código para todas.

Gemini va por Antigravity CLI (`agy acp`), con el protocolo de los editores, porque su modo sin pantalla rechaza los comandos en vez de preguntar. Por defecto escribe en su carpeta sin avisar, así que la oficina lo arranca con unos ajustes propios que añaden la regla de preguntar. Los de la persona no se tocan.

Quitar una IA preparada solo la esconde. Quitar una propia la borra.

La conversación abierta llega por trozos y vive aparte del resto del estado: mientras alguien contesta no se vuelve a dibujar la sala.

## Lo que no se trajo

Medidores de consumo, charla entre agentes, incidentes, acceso desde el móvil por la red, aplicación de escritorio, y los paseos a por café con jefe. El acceso por red queda fuera a propósito: la oficina es solo para quien la abre.
