# Trazo

Editor colaborativo de modelos y diagramas. Requiere Node.js 22.13+ y un navegador moderno.

## Inicio

Desde esta carpeta, ejecutá `npm.cmd ci` si faltan las dependencias y elegí un modo. Abrí http://127.0.0.1:5173 en el equipo anfitrión.

- **Red local**: `npm.cmd run lan` compila y sirve Trazo para los equipos de la misma red. Si Windows lo solicita, permití Node.js en la red privada.
- **Desarrollo en este equipo**: `npm.cmd run dev` arranca Vite y el servidor de salas.
- **Versión compilada en este equipo**: `npm.cmd run build` y después `npm.cmd start`.

## Colaborar

1. Abrí el proyecto local y elegí **Compartir**. Ingresá un nombre, elegí color y presioná **Crear sala**. Esto copia el modelo actual una vez. Las siguientes ediciones compartidas pertenecen a la sala.
2. Elegí la dirección de la red Wi-Fi o Ethernet, copiá el enlace y envialo. Otra persona puede abrirlo en su navegador sin instalar nada. También podés usar una ventana privada para probar con dos identidades.
3. Para volver a colaborar, usá el mismo enlace o **Salas recientes** en el menú de proyectos. Para hacer una copia local de la sala, exportá e importá el JSON.
4. En un mismo diagrama se ven los cursores, las selecciones y el arrastre en vivo. El zoom y las pestañas son independientes. En **Compartir** se puede consultar qué diagrama ve cada persona.

El servidor debe estar encendido. Este modo está pensado para una red de confianza: usa HTTP sin cuentas y el enlace da acceso de edición. No requiere exponer puertos a Internet.

## Probar el editor

1. En **Tienda online**, cambiá el nombre de **Procesar pago**.
2. Abrí **Gestión de pedidos** desde **Usado en**. El nombre se comparte, pero podés mover la forma sin cambiar su posición en **Flujo de compra**.
3. Usá el menú superior del proyecto para crear otro. Agregá una forma con la barra inferior y un clic en el lienzo. Uní dos formas arrastrando desde un punto del borde al otro elemento.
4. Creá otro diagrama con `+` y arrastrá un elemento desde el explorador para reutilizarlo. También podés arrastrar un diagrama a una carpeta. En `…` sobre una carpeta podés crear subcarpetas y diagramas.
5. **Supr** quita la representación y sus conexiones del diagrama actual. **Eliminar del proyecto** elimina el elemento de todos los diagramas. Ctrl+Z y Ctrl+Y deshacen y rehacen durante la sesión del proyecto.

## Datos

Los proyectos locales se guardan en IndexedDB del navegador para la dirección exacta indicada arriba. Para editar en varias pestañas usá una sala. Antes de borrar datos del navegador o cambiar de equipo, usá **Exportar**.

Las salas se guardan en `.trazo/rooms.sqlite` en el equipo anfitrión. `TRAZO_DATA` permite elegir otro directorio y `PORT` otro puerto. Para respaldar todas las salas, detené el servidor y copiá la carpeta completa. El navegador conserva una caché de cada sala. Si se interrumpe la conexión durante la edición, conservá la pestaña abierta hasta recuperar el indicador **En vivo**.

`src/live.ts` sincroniza con Yjs por entidad y propiedad. Dos ediciones simultáneas de la misma propiedad se resuelven a un único valor; no hay edición letra por letra. El bloqueo por arrastre es visual y cooperativo. `server.mjs` recibe cambios por WebSocket y persiste únicamente los del modelo. Los cursores y posiciones transitorias se transmiten por Awareness. `src/Canvas.tsx` adapta el modelo a React Flow y `src/main.tsx` gestiona la sesión y los paneles.
