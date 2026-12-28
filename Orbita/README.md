# Órbita

Abre [Órbita.html](./Órbita.html) con doble clic en el navegador. El archivo incluye fuentes, personajes, escenarios y código. Puedes copiar solo ese HTML a otro equipo. No necesita instalación ni claves.

Esta versión es un **prototipo visual de solo lectura**. Los perfiles y eventos son ejemplos. No se conecta a Claude Code ni a NVIDIA, no ejecuta tareas y no cambia las oficinas originales.

![Vista principal](vistas/estacion.png)

## Recorrido de dos minutos

1. Abre **Plantillas** y compara Estación Aurora, Jardín lunar, Núcleo NVIDIA y Base Claude. También puedes pulsar el nombre de la sala. Antes de sustituir tu distribución, usa **Guardar copia** si quieres conservarla.
2. Selecciona un personaje o su fila en **Agentes**. En **Editar perfil** puedes elegir aspecto, color, orientación, nombre, rol, proveedor de ejemplo y puesto. El botón de persona con un signo más añade un perfil de ejemplo.
3. En **Personalizar → Espacio** cambia la base, el cielo y la luz. Puedes usar una imagen PNG, JPEG o WebP de hasta 750 KB como fondo exterior. La estructura de las paredes y el suelo es fija en cada base.
4. En **Muebles** añade, duplica o quita elementos de las tres colecciones. Arrástralos sobre la escena o selecciónalos en la lista y usa las flechas. La capa indica qué objeto se ve delante. Mover un puesto de la plantilla también mueve la silla y el personaje vinculado. Mover solo el personaje lo separa.
5. Pulsa **Guardar** para aplicar los cambios. En **Plantillas → Guardar copia** puedes archivar distintas versiones. **Exportar diseño** genera un archivo JSON que se recupera con **Importar**. El archivo incluye los nombres, roles y la imagen de fondo que hayas añadido.
6. Abre **Actividad** para buscar eventos de ejemplo. En **Modo demo** puedes detener los cambios automáticos. Los estados de trabajo, espera y pausa rotan cada 30 segundos mientras la demo está visible y el editor cerrado.

## Controles de vista

- Los botones inferiores cambian la iluminación, ocultan los nombres, amplían la sala y centran la cámara. Con zoom puedes arrastrar la vista o enfocarla con el teclado y desplazarte con las flechas.
- El engranaje permite ampliar el texto, aumentar el contraste y reducir el movimiento. La lista ofrece acceso a todos los perfiles sin tener que pulsar sobre personajes pequeños.
- En el editor, las flechas mueven la selección y Mayús aumenta el paso. Ctrl+Z deshace, Ctrl+Mayús+Z rehace y Escape sale de la vista ampliada o del diálogo actual.

## Qué se conserva

El navegador guarda la distribución, los perfiles y las preferencias de este archivo en almacenamiento local. Cambiar de navegador, dispositivo o ruta puede aislar esos datos. Si el navegador bloquea el almacenamiento o se queda sin espacio, exporta una copia antes de cerrar. Los cambios del editor pendientes de guardar se pierden al recargar.

La demo admite 16 perfiles, 100 objetos y hasta 20 copias, dentro de la cuota del navegador. Se pueden superponer objetos para crear composiciones. Si se oculta algo, usa el selector de muebles y cambia su capa.

[Comparar las opciones y consultar las mejoras propuestas](./MEJORAS.md)

## Desarrollo y comprobaciones

Para modificar el proyecto usa una versión reciente de Node.js con soporte para archivos TypeScript en las pruebas. Se verificó con Node 26 y Edge en Windows.

```powershell
npm ci
npm run dev
npm run build
npm test
npm run test:browser
npm run preview:images
```

El servidor de desarrollo utiliza Vite. El empaquetado con esbuild crea el HTML autónomo. Las dos últimas órdenes usan Edge en segundo plano a través de Playwright. Las pruebas del navegador comprueban interacciones, guardado, simulación táctil y accesibilidad con axe-core. Las imágenes de revisión se generan en la carpeta qa.

Los dos catálogos de origen conservan sus licencias y avisos en [art/claude](public/art/claude/) y [art/nvidia](public/art/nvidia/). El HTML incluye también los avisos de las bibliotecas y fuentes. Las ilustraciones y personajes nuevos están en [art/extras](public/art/extras/).
