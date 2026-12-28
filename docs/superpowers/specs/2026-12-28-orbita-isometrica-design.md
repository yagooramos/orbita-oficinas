# Órbita Isométrica: diseño

**Por qué.** Los fondos, bases y personajes de Órbita Mundos gustan más, pero el formato de Órbita (sala en rombo que llena la pantalla, personajes pequeños que miran a izquierda o derecha, muebles movibles) es el preferido.

**Objetivo.** Todo el contenido nuevo en el formato anterior, en una carpeta nueva y sin tocar las versiones existentes.

## Opciones

1. **Redibujar las bases y mesas en isométrico (elegida).** Mismo generador, ángulo y escala que las salas originales. Más trabajo de dibujo, resultado coherente y muebles movibles.
2. Deformar las plataformas de Órbita Mundos hasta encajarlas en el rombo. Rápido, pero mezcla perspectivas y los muebles quedarían pintados en el suelo.
3. Usar solo los fondos nuevos tras las dos salas antiguas. Se perderían las bases.

## Decisiones

- El suelo mide 26 × 20 unidades. Cada pieza guarda el centro inferior de su dibujo en porcentaje, como en Órbita, así que los diseños antiguos se importan sin convertir posiciones.
- Cada mundo tiene las mismas once piezas (mesa, silla, banco, decoración…). Cambiar de base sustituye cada una por su equivalente.
- Una sala sin retocar recibe la distribución de la nueva base. Una sala retocada conserva la suya.
- Las sombras van en una capa bajo todos los muebles.
- Girar usa el dibujo girado si existe y un reflejo si no.
- Los personajes nuevos se reducen al marco de 52 × 56 de los antiguos. La posición de los accesorios se mide en cada dibujo.
- Formato de archivo `orbita: 3`. Se importan las versiones 1 y 2.

## Fuera de alcance

Conectar la demo con agentes reales y cambiar las versiones anteriores.
