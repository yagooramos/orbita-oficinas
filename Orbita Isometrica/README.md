# Órbita Isométrica

Abre [Órbita Isométrica.html](./Órbita%20Isométrica.html) con doble clic. Funciona sin Internet y no hay que instalar nada.

Une las dos versiones anteriores: la sala isométrica de [Órbita](../Orbita/), con su ángulo, su tamaño y sus muebles movibles, y los 20 mundos y 40 personajes de [Órbita Mundos](../Orbita%20Mundos/). Las dos siguen intactas en sus carpetas y cada versión guarda sus diseños por separado.

![Jungla esmeralda](./vistas/escritorio.png)

[Los 20 mundos](./vistas/mundos.png) · [Los 40 personajes](./vistas/personajes.png) · [Editor de muebles](./vistas/muebles.png) · [16 agentes](./vistas/dieciseis-agentes.png) · [Móvil](./vistas/movil.png)

**La actividad es simulada.** La demo muestra estados de ejemplo. No accede a tus cuentas ni envía órdenes a Claude o NVIDIA.

## Qué puedes hacer

- **Mundos.** Mira tu equipo en cada mundo con la vista previa y pulsa **Usar mundo**. El corazón guarda favoritos.
- **Personalizar → Espacio.** Combina 20 fondos con 20 bases, cambia el tono, elige día o noche o usa tu propia imagen. Si no has tocado los muebles, cada base trae su distribución. Si ya los has colocado a tu gusto, se quedan en su sitio y cambian de estilo.
- **Personalizar → Muebles.** Arrastra cualquier pieza, muévela con las flechas, gírala, duplícala o quítala. Al mover o girar una mesa van con ella la silla y el agente. Hay 11 piezas por cada mundo nuevo, además de las de Claude, NVIDIA y Órbita. **Recuperar la distribución original** deshace la colocación.
- **Personalizar → Agentes.** Hasta 16 perfiles, con 40 animales y criaturas, los 34 personajes anteriores y 7 accesorios. Si faltan mesas, se monta un puesto nuevo mientras quede sitio.
- **Personalizar → Ambiente.** Clima, destellos, animaciones y qué hacen los agentes en las pausas.

**Ctrl+Z** deshace en el editor y **Ctrl+Mayús+Z** rehace. **Escape** cierra diálogos y la vista ampliada.

## Traer diseños anteriores

En la versión antigua usa **Exportar diseño** y aquí **Mundos → Importar**.

- De **Órbita** se conservan los muebles, las posiciones y el equipo. El cielo se sustituye por el paisaje de esa base.
- De **Órbita Mundos** se conservan el equipo, el fondo, la base y el ambiente. Los puestos se reparten en la sala nueva.

El diseño se guarda en el navegador. Exporta una copia antes de cambiar de equipo, mover el HTML o borrar los datos del navegador.

## Desarrollo

Hace falta una versión reciente de Node.js, y Edge para las pruebas de navegador y para dibujar.

```powershell
npm ci
npm run dev
npm run build
```

| Orden | Qué comprueba |
| --- | --- |
| `npm test` | Modelo: puestos, giros, cambio de base, importación y validación |
| `npm run test:browser` | Recorrido completo de escritorio, guardado, anchuras y accesibilidad con axe-core |
| `npm run test:movil` | Uso táctil emulado, animaciones, movimiento reducido y demo |
| `npm run test:worlds` | Los 20 mundos: imágenes, etiquetas sin solapes y agentes dentro de la sala |
| `npm run preview:images` | Capturas en `qa` |

Las comprobaciones automáticas no sustituyen una revisión con lector de pantalla o en un teléfono real.

### Cómo se dibuja

Las bases y los muebles nuevos se modelan en 3D y se fotografían en pixel art con el mismo generador, cámara y escala que la oficina original de Claude. Por eso encajan con los muebles antiguos.

| Archivo | Contenido |
| --- | --- |
| [arte/lib.js](./arte/lib.js) | Generador original de la oficina de Claude |
| [arte/formas.js](./arte/formas.js) | Piezas reutilizables: árboles, rocas, corales, suelos |
| [arte/mundos.js](./arte/mundos.js) | Los 18 decorados nuevos |
| [arte/dibujar.mjs](./arte/dibujar.mjs) | `npm run arte` los dibuja todos. `npm run arte -- 4 9` solo esos mundos |
| [arte/animales.mjs](./arte/animales.mjs) | `npm run arte:animales` reduce los personajes al marco antiguo |

Solo hay que ejecutarlos si cambias los dibujos: las imágenes ya están incluidas.

## Créditos

Los fondos y las láminas de personajes proceden de [Órbita Mundos](../Orbita%20Mundos/ILUSTRACIONES.md). Los recursos y el generador de las oficinas originales conservan sus licencias y avisos en [Claude](./public/art/claude/) y [NVIDIA](./public/art/nvidia/).
