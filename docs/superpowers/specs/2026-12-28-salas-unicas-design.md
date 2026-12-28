# Una sala distinta para cada mundo

**Petición:** ¿por qué hay árboles en todos? Personalizar más cada uno: colores, decoración y todo.

## Qué fallaba

1. Las 18 salas nuevas usaban solo tres distribuciones, con la pieza central siempre en el mismo punto.
2. Había una única mesa y un único banco que cambiaban de color.
3. La pieza grande de las esquinas era una planta en más de la mitad de las salas, y los terrenos añadían más árboles.
4. Varios suelos repetían tablones o losas.

## Decisiones

| Tema | Decisión | Motivo |
| --- | --- | --- |
| Árboles | Solo en jungla, bosque y jardín japonés. Pocas palmeras en la isla y el oasis, y alguna acacia en la sabana | Que un árbol signifique algo |
| Distribución | Una por sala, en `src/planes.json` | Se reconoce la sala por su forma |
| Mesa, silla, banco y mesa baja | Un modelo propio por mundo | El color solo no bastaba |
| Pantallas | Mismo sitio en todas las mesas | Las animaciones y los agentes encajan sin casos especiales |
| Piezas nuevas | `rincon` (grande) y `detalle` (pequeña) en cada mundo | Dan a cada sala algo que no tiene ninguna otra |
| Suelos | Dibujados a partir de la distribución | El medallón queda bajo la pieza central y cada puesto del pantano, sobre su hoja |
| Estación y Placa | Conservan sus muebles. La Estación cambia cerezos y palmeras por telescopio, satélite y meteoritos | Son las oficinas originales |

## Qué se comprueba

- Dos salas no comparten más de tres sitios entre mesas y pieza central.
- Caben 16 agentes en las 20 bases sin mesas superpuestas.
- Con el equipo inicial, ningún nombre tapa la cara de otro agente.

## Salas guardadas

Se reconoce una sala antigua sin retocar por la huella de sus piezas y pasa a la distribución nueva. Si se movió algo, no se toca. El formato de exportación no cambia.
