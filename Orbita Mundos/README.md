# Órbita Mundos

Abre [Órbita Mundos.html](./Órbita%20Mundos.html) con doble clic. El archivo incluye todo lo necesario para usar la demo sin Internet. La [versión anterior](../Orbita/Órbita.html) sigue en su carpeta y usa un guardado independiente.

Los fondos, bases, personajes y puestos de la colección se dibujan en pixel art. Los fondos tienen 288 × 192 píxeles y las plataformas nuevas 240 × 160. Los gráficos se amplían con bordes nítidos. Los textos y los controles conservan la tipografía de la oficina anterior.

**La actividad es simulada.** La demo muestra estados y eventos de ejemplo, no accede a tus cuentas ni envía órdenes a Claude o NVIDIA. Los estados cambian cada 30 segundos mientras la pestaña está visible y el editor cerrado. Puedes detenerlos en **Modo demo**.

[Comparar los 20 mundos](./vistas/mundos.png) · [Conocer los 40 personajes nuevos](./vistas/personajes.png) · [Ver la versión móvil](./vistas/movil.png)

![Jungla esmeralda](./vistas/jungla.png)

## Cómo personalizar la oficina

1. En **Mundos**, pulsa una miniatura para ver a tu equipo en ese entorno. Usa las flechas de la vista previa para comparar y pulsa **Usar mundo**. El corazón guarda un favorito. El equipo conserva nombres, roles, apariencias y proveedores.
2. En **Personalizar → Espacio**, mezcla 20 fondos con 16 bases. La base determina el tipo de puesto y la distribución. El botón **Usar la base de este paisaje** recupera la combinación sugerida. Puedes cambiar el tono, alternar día y noche o usar tu propia imagen PNG, JPEG o WebP de hasta 750 KB.
3. En **Personalizar → Agentes**, añade hasta 16 perfiles en total o elige uno existente. Hay 40 animales y criaturas, 34 personajes anteriores y 7 accesorios opcionales. Puedes girarlos, cambiar el tono, editar nombre, rol y proveedor e intercambiar puestos. Solo se ven los puestos de tu equipo. La decoración forma parte del entorno.
4. En **Personalizar → Ambiente**, elige el clima automático o uno fijo. **Despejado** quita las partículas. Los destellos y la animación de los agentes tienen interruptores independientes. Durante las pausas pueden descansar en su puesto, pasear o alternar ambas cosas. Los paseos se ven al volver a la oficina.
5. Pulsa **Guardar** para confirmar los cambios. En **Mundos → Guardar copia** puedes conservar hasta 20 diseños, según el espacio del navegador. Antes de probar otra combinación, guarda una copia de la que quieras conservar.

Cuatro bases tienen dos variantes ilustradas. El santuario sumergido se convierte en nenúfar en el pantano, la terraza de cedro se cubre de tejas bajo la lluvia, la ciudadela se eleva sobre las islas flotantes y el hangar pasa a ser una plataforma lunar en la colonia. Así cada uno de los veinte mundos tiene su propia silueta y sus propios puestos.

## Guardar y compartir

**Mundos → Exportar diseño** crea un archivo `.orbita.json` que puedes compartir e importar desde otro dispositivo. Incluye los datos de los perfiles y el fondo personal, si lo hay. Al cargar una copia de **Mis diseños** también se restaura el equipo que contenía.

Para traer perfiles de la demo anterior, usa **Plantillas → Exportar diseño** en la versión anterior y **Mundos → Importar** aquí. La importación se guarda como copia. Conserva los perfiles y recupera la estación Claude o la placa NVIDIA. Los muebles sueltos se omiten.

El almacenamiento local depende del navegador, de la ruta del archivo y del espacio disponible. Exporta una copia antes de cambiar de equipo, mover el HTML o borrar los datos del navegador. Los cambios pendientes en el editor se pierden al recargar.

## Accesibilidad y navegación

- El engranaje permite mostrar nombres, ampliar el texto, aumentar el contraste y reducir el movimiento. La demo respeta también la preferencia del dispositivo.
- Elige un personaje desde la escena o desde **Agentes**. En móvil, a partir de siete perfiles, los nombres de la escena aparecen al enfocar o seleccionar. La lista conserva todos los nombres y estados.
- Con el zoom por encima del 100 %, arrastra para desplazarte o enfoca la sala y usa las flechas. Pulsa el porcentaje para restablecer la vista.
- **Escape** cierra diálogos o sale de la vista ampliada. Fuera de los campos de texto, **Ctrl+Z** deshace cambios del editor y **Ctrl+Mayús+Z** los rehace. En Mac usa **⌘**.

## Desarrollo

El HTML ya está compilado. Para editar el proyecto usa una versión reciente de Node.js con soporte para ejecutar TypeScript y Edge para las pruebas de navegador.

```powershell
npm ci
npm run dev
```

Si editas las láminas de arte, ejecuta `node pixel-art.mjs` para regenerar los sprites y sus paletas. Para compilar y verificar desde la carpeta del proyecto, ejecuta las siguientes órdenes.

```powershell
npm run build
npm test
npm run test:browser
npm run test:worlds
npm run preview:images
```

Las pruebas de modelo recorren las 320 combinaciones de fondo y base para equipos de 1 a 16 agentes. Las de navegador prueban las veinte plantillas, el guardado y la importación, los controles de clima y movimiento, la navegación táctil emulada y comprobaciones automáticas con axe-core. Estas comprobaciones no sustituyen una revisión manual con lectores de pantalla o dispositivos físicos. Las capturas de prueba se generan en `qa`.

[Ilustraciones e instrucciones de generación](./ILUSTRACIONES.md) · [Recursos de Claude](./public/art/claude/) · [Recursos de NVIDIA](./public/art/nvidia/) · [Personajes de Órbita](./public/art/extras/). Se incluyen los avisos de licencia de las colecciones originales, las fuentes y las bibliotecas.
