# Integración de la sala con su paisaje

**Petición:** más integración entre el fondo y la base, y personajes acordes con el espacio.

## Qué fallaba

1. La base flotaba delante del fondo, sin suelo ni sombra.
2. Los píxeles del fondo eran unas tres veces más gruesos que los de la sala.
3. Los 20 mundos compartían el mismo equipo y la misma luz.

## Decisiones

| Tema | Decisión | Motivo |
| --- | --- | --- |
| Terreno | Una lámina por paisaje, con la cámara y escala de la sala | Une el horizonte del fondo con la base |
| De quién depende | Del fondo, no de la base | Con 40 láminas o menos se cubren las 400 combinaciones |
| Orilla | Franja aparte por delante de la sala | Tapa el borde sin interferir con los clics |
| Fondos | Scale2x dos veces | Afina el píxel sin inventar detalle |
| Luz | Un filtro de color por paisaje sobre la sala entera | Afecta igual a suelo, muebles y personajes |
| Equipo | Diez habitantes por mundo. Los seis primeros son el equipo inicial | Nombres y tareas no cambian |
| Al viajar | Solo cambia quien conserva el aspecto propio del mundo anterior | No se pierde lo elegido a mano |

## Orden de las capas

Fondo → terreno → sala (suelo, sombras, muebles y agentes, con la luz) → orilla → etiquetas y zonas de clic.

## Límites

- Una foto propia no lleva terreno ni luz, porque no se conoce su paisaje.
- El formato de exportación no cambia. Los diseños guardados con la versión anterior se leen y su equipo inicial se adapta una vez.
