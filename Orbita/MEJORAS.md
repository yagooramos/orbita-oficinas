# Órbita · Propuesta de evolución

**Mi elección es Estación Aurora.** La sala conserva el ventanal de Claude y aprovecha las consolas de NVIDIA para distinguir las zonas de trabajo. Los personajes se pueden intercambiar sin perder la etiqueta del proveedor. Reservaría el verde, el amarillo y el gris azulado para los estados de actividad.

[Probar el prototipo](./Órbita.html) · [Guía de uso](./README.md)

![Estación Aurora con los dos equipos en una misma sala](vistas/estacion.png)

## Cuatro direcciones para la misma oficina

| Plantilla | Qué permite comparar | Cuándo la elegiría |
| --- | --- | --- |
| [Estación Aurora](vistas/estacion.png) | Mobiliario mixto, holograma y fondo violeta | Como vista habitual para distinguir los dos equipos de un vistazo |
| [Jardín lunar](vistas/jardin.png) | Menos puestos, luz cálida, cerezos, acuario y un gato dormido | Si se prioriza el descanso visual y se trabaja con pocos agentes |
| [Núcleo NVIDIA](vistas/nucleo.png) | Placa base, componentes electrónicos y cielo turquesa | Para una oficina más técnica y con muchos puestos |
| Base Claude | La estación espacial con su distribución original y un cielo discreto | Como referencia de continuidad con la oficina actual |

Cada plantilla sustituye el espacio visible. No hace falta visitar otras salas para encontrar agentes. La [vista móvil](vistas/movil.png) coloca la lista debajo de la escena.

## 1. Conectar agentes de verdad

El prototipo utiliza ejemplos. Antes de ampliar el catálogo, comprobaría que cada estado que aparece en la sala corresponde a un evento real.

| Mejora propuesta | Qué debería poder comprobarse |
| --- | --- |
| Observador local de Claude Code | Una sesión que ya se ve en la oficina de Claude aparece en Órbita sin volver a iniciarla. |
| Observador local de NVIDIA | Las sesiones abiertas en la oficina NVIDIA aparecen con su modelo. La vista no necesita leer su clave ni consultar modelos para comprobar si responden. |
| Canal exclusivo de lectura | La vista solo recibe la información necesaria para dibujar la oficina. No puede enviar tareas, interrumpir, responder permisos ni aceptar planes. |
| Identidad estable | Combinar proveedor, sesión y subagente. Dos sesiones con el mismo nombre pueden convivir y una reconexión no duplica personajes. |
| Imagen inicial y cambios posteriores | Al abrir se recupera el equipo activo. Después solo viajan los cambios. Si hay una interrupción se solicita una actualización completa. |
| Estados independientes | Separar trabajo, espera de revisión, cola de NVIDIA, pausa, tarea finalizada, error y desconexión. Mostrar la última actualización fiable. |
| Fallos parciales | Si se cierra una de las oficinas, marcar esa fuente como desconectada y mantener la otra visible. Nunca sustituir una caída con actividad simulada. |
| Privacidad por defecto | Usar alias de proyecto. Omitir mensajes, rutas completas, fragmentos de código, claves y argumentos de herramientas. Mantener el historial fuera del archivo de diseño. |
| Acceso desde el móvil | Probar primero en el propio ordenador. Para acceso en red, ofrecer emparejamiento temporal de lectura, revocación y caducidad. |

**Prueba de aceptación.** Abrir un agente de cada origen, provocar una espera en uno y terminar la tarea del otro. Cerrar y volver a abrir una fuente. Verificar los estados y puestos, la ausencia de duplicados y que Órbita no ha iniciado peticiones a los modelos.

## 2. Hacer que la sala explique el trabajo

- Mostrar al pasar el cursor o tocar un personaje el proyecto, la fase y el tiempo que lleva en ese estado. Reservar los textos largos para la ficha.
- Usar las pantallas de los escritorios para distinguir lectura, escritura, análisis y pruebas con pequeños símbolos. Mantener una equivalencia textual en la lista.
- Mostrar los subagentes como ayudantes de su agente principal y permitir agruparlos cuando falte espacio.
- Añadir filtros combinables por proveedor, proyecto y estado. Un filtro de «Necesita atención» debería incluir esperas y errores.
- Permitir fijar agentes en la lista sin desplazar sus puestos físicos y ofrecer un botón que centre la cámara en cada uno.
- Convertir la pizarra en un resumen del progreso cuando existan datos suficientes. Omitir porcentajes y estimaciones sin fuente fiable.
- Añadir una línea de tiempo local con duración por fase, última señal y reanudaciones. Permitir borrar el historial o no guardarlo.
- Ofrecer un modo discreto para compartir pantalla, ocultando nombres de proyectos y tareas con una sola acción.
- Añadir avisos opcionales y silenciosos para esperas prolongadas. Agrupar notificaciones repetidas y respetar un horario de descanso.

## 3. Dar más libertad al editor

- Separar suelo, ventanas, paredes y luces. Las bases actuales conservan estos elementos en la misma ilustración. Esta mejora permitiría, por ejemplo, combinar el suelo de circuitos con el ventanal espacial.
- Añadir ajuste a cuadrícula, guías de alineación, giro isométrico de muebles y una opción para evitar solapamientos. Permitir superposiciones intencionadas con alfombras y objetos decorativos.
- Crear conjuntos reutilizables con mesa, silla, pantallas y decoración. Permitir selección múltiple, bloqueo de objetos y duplicado de zonas.
- Guardar distribuciones compactas para 4, 8 y 16 perfiles y definir dónde colocar agentes adicionales. Mantener accesible en la lista a quien no tenga mesa.
- Incorporar fondos con lluvia tras el cristal, un jardín orbital, un estudio de madrugada, una biblioteca y una estación submarina. Dar a cada uno su versión diurna y nocturna.
- Añadir un ciclo horario local opcional con transición suave y una hora fija para capturas.
- Guardar variantes rápidas de un personaje con colores, visor, accesorio y distintivo de rol. Separar el aspecto del proveedor para que pueda conservarlo si cambia el modelo.
- Permitir asociar perfiles por proyecto, función o alias y decidir qué perfil gana cuando coinciden varias reglas.
- Crear rutas de paseo al sofá, la cafetera y el acuario para las pausas confirmadas. Recalcular el recorrido al mover muebles y volver al puesto al recibir trabajo.
- Permitir exportar solo la decoración, sustituyendo todos los nombres por alias. Incluir una vista previa de los datos compartidos.
- Guardar versiones con fecha, restauración de borradores y una papelera para copias eliminadas.

## 4. Priorizar rendimiento y accesibilidad

| Tema | Ya en el prototipo | Siguiente mejora |
| --- | --- | --- |
| Carga | Una página sin dependencias de red. El cielo se calcula al cambiar el tamaño o el fondo. | Medir el tiempo hasta que se puede seleccionar un agente en un teléfono de gama media. Cargar bajo demanda las colecciones que no se usan. |
| Consumo | Muebles estáticos reutilizados. La demo para su reloj cuando la pestaña se oculta. | Añadir modo de bajo consumo, limitar los efectos decorativos y medir memoria con 16 perfiles y 100 piezas durante una hora. |
| Teclado | Selectores, flechas de posición, foco visible, deshacer y rehacer. | Añadir una lista directa de atajos, salto al primer agente en espera y acceso rápido al editor. |
| Lectura | Etiquetas con texto e icono, alto contraste y tamaño ampliado. | Probar con NVDA y VoiceOver. Anunciar solo cambios importantes y permitir silenciar esos anuncios. |
| Movimiento | Ajuste de movimiento reducido y respeto de la preferencia del dispositivo. | Ofrecer una vista de lista sin escena, con toda la información y sin animación. |
| Móvil | Vista vertical, controles táctiles y zoom con desplazamiento. | Validar en Safari y Android físicos, probar orientación horizontal y añadir ampliación con dos dedos. |
| Persistencia | Guardado local y archivos JSON validados. | Usar IndexedDB para colecciones grandes, detectar espacio insuficiente antes de guardar y permitir copias automáticas locales. |

## Orden recomendado

1. **Elegir la apariencia** comparando Estación Aurora y Jardín lunar con los mismos perfiles.
2. **Validar la lectura real** con un agente de cada proveedor, una desconexión y una reconexión.
3. **Probar rendimiento y accesibilidad** con el volumen habitual de trabajo, teclado, lector de pantalla y un teléfono físico.
4. **Ampliar la personalización** con capas independientes, conjuntos de muebles y recorridos de descanso.

Mantendría fuera del visor la escritura de instrucciones, la aprobación de permisos y cualquier opción que cambie el trabajo real de un agente.
