# Oficinas de agentes

Oficinas isométricas en pixel art para ver trabajar a un equipo de agentes de IA. Este repositorio conserva cada etapa del proyecto en su carpeta.

![Órbita Isométrica](./Orbita%20Isometrica/vistas/escritorio.png)

## Empieza por la última

**[Órbita Isométrica](./Orbita%20Isometrica/)** es la que está en funcionamiento. Abres sesiones de trabajo desde la sala con Claude, Codex, Gemini, NVIDIA u otra IA, en 20 mundos con 74 personajes y muebles que puedes mover.

1. Instala [Node.js](https://nodejs.org) 22 o posterior y una IA de terminal, como Claude Code, Codex o Antigravity (Gemini). Inicia sesión en ella.
2. Descarga el repositorio y abre `Orbita Isometrica/Orbita.cmd` con doble clic.
3. Pulsa **Nueva sesión**, elige una carpeta y escribe la tarea.

**[Instrucciones completas](./Orbita%20Isometrica/README.md)**, también para usar otras IAs. Si solo quieres mirar, `Órbita Isométrica.html` es una demo sin IAs.

![Las 20 salas con su equipo](./Orbita%20Isometrica/vistas/salas.png)

## Etapas

| | Carpeta | Qué es |
| --- | --- | --- |
| 1 | [Oficina-2](./Oficina-2/) | Oficina original de Claude |
| 2 | [OficinaNvidia-2](./OficinaNvidia-2/) | Oficina original de NVIDIA |
| 3 | [Orbita](./Orbita/) | Las dos oficinas combinadas en una sala isométrica con editor |
| 4 | [Orbita Mundos](./Orbita%20Mundos/) | 20 fondos, bases nuevas y 40 personajes |
| 5 | [Orbita Isometrica](./Orbita%20Isometrica/) | Los mundos y personajes nuevos en el formato isométrico, con agentes reales |

El [historial de cambios](../../commits/main) tiene un commit por etapa. Las decisiones de la última están en [el formato isométrico](./docs/superpowers/specs/2026-12-28-orbita-isometrica-design.md), [la integración con el paisaje](./docs/superpowers/specs/2026-12-28-integracion-paisaje-design.md), [la personalidad de cada sala](./docs/superpowers/specs/2026-12-28-salas-unicas-design.md), [la oficina real](./docs/superpowers/specs/2026-12-28-oficina-real-design.md) y [las sesiones](./docs/superpowers/specs/2026-12-28-sesiones-design.md).

## Privacidad

Órbita Isométrica usa la sesión que cada persona tenga iniciada en su IA y guarda las conversaciones, y la clave de NVIDIA si la pone, en su ordenador, fuera del repositorio. Las etapas 3 y 4 son demos sin conexión. Las oficinas 1 y 2 usan las claves de cada persona, que se guardan fuera del repositorio. Aquí no hay ninguna clave real: las que aparecen en las pruebas de la oficina de NVIDIA son inventadas.

## Licencias

Las oficinas de Claude y NVIDIA y sus recursos conservan sus licencias y avisos dentro de cada carpeta.
