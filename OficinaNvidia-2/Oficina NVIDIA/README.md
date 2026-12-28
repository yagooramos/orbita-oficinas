# Oficina NVIDIA

Una oficina en pixel art, dentro de un ordenador, donde trabajan robots que piensan con los modelos de la API de NVIDIA. Les das una carpeta y una tarea, lees lo que responden y contestas sus permisos, preguntas y planes sin abrir una terminal.

![La placa base con los robots trabajando; tres esperan una respuesta](docs/images/placa.png)

## Abrirla en Windows

**Necesitas** [Node.js](https://nodejs.org) 22 o posterior y una clave de NVIDIA, que se consigue en [build.nvidia.com](https://build.nvidia.com/settings/api-keys).

1. Descomprime el ZIP en una carpeta fija, por ejemplo `Documentos\Oficina NVIDIA`.
2. Haz doble clic en **`Oficina-NVIDIA.cmd`**. La primera vez instala lo necesario y abre la oficina en el navegador; las siguientes solo la abre.
3. Pulsa **+ Nueva sesión** y pega tu clave. Solo se pide una vez.

Si Windows avisa de que el archivo viene de internet, pulsa **Más información → Ejecutar de todas formas**. Para cerrar la oficina, cierra su ventana: las conversaciones quedan guardadas y se retoman desde **+ Nueva sesión → Conversaciones recientes**.

Es un programa aparte de la oficina de los Claudes y las dos pueden estar abiertas a la vez.

## Qué significa lo que ves

| Globo | Qué pasa | Qué haces |
|---|---|---|
| `!` amarillo | Pide permiso para hacer algo | Púlsalo y permite o deniega |
| `?` amarillo | Te hace una pregunta | Púlsalo y elige una opción o escribe la tuya |
| `? plan` amarillo | Tiene un plan listo | Púlsalo y apruébalo o pide cambios |
| `⏳` | Espera su turno: NVIDIA limita las peticiones por minuto | Nada, sigue solo |

- **El color** del robot es el de su modelo: Nemotron verde, GLM azul, Kimi morado, MiniMax rojo, Qwen naranja, Step cian, Laguna amarillo, Inkling rosa. Los pequeños son sus ayudantes. El dorado eres tú.
- **Hay 16 mesas.** Del 17 en adelante trabajan de pie.
- **Cada modelo trabaja distinto.** Si uno se atasca, abre otra sesión con otro.
- **No todos contestan siempre.** Al arrancar, la oficina pregunta a cada modelo si responde. Los que no, salen al final de la lista como «no contesta ahora».

## Qué se envía y qué se guarda

- Lo que un robot lee de tu proyecto **se envía a NVIDIA** para que el modelo pueda pensar. El acceso gratuito es de prueba: no lo uses con proyectos confidenciales.
- La clave y las conversaciones se guardan solo en tu ordenador, en `.oficina-nvidia` dentro de tu carpeta de usuario. La clave no se escribe en ningún registro.
- Un robot lee tu carpeta por su cuenta; para escribir o ejecutar algo te pide permiso. En el modo **Aceptar ediciones** solo pregunta para ejecutar.

## Ajustes

Todos son opcionales y se dan como variables de entorno:

| Variable | Para qué |
|---|---|
| `OFICINA_NVIDIA_POR_MINUTO` | Peticiones por minuto que se permite la oficina (40) |
| `AGENT_OFFICE_PORT` | Puerto (3344) |
| `AGENT_OFFICE_HOME` | Carpeta de la clave y las conversaciones |

**Para actualizar**, descomprime la versión nueva encima y vuelve a abrir `Oficina-NVIDIA.cmd`.

**Para quitarla**, borra su carpeta y, si no quieres conservar la clave ni las conversaciones, también `.oficina-nvidia`.

## De dónde sale

Parte de [Claude Office](https://github.com/W17ant/Claude-Office), de W17ant (MIT). Los créditos están en [NOTICE.md](NOTICE.md). Es un proyecto independiente: no lo hace, patrocina ni aprueba NVIDIA.
