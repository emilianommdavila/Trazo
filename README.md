# Trazo

Editor colaborativo de modelos y diagramas. Requiere Node.js 22.13+ y un navegador moderno.

**[Trazo Cloud](cloud/README.md)**: acceso privado con Google, espacios de trabajo, edición simultánea y despliegue opcional en Cloudflare. El servidor local sigue funcionando sin cuentas.

## Arquitectura empresarial

Entrá en **Arquitectura** o elegí la perspectiva **Arquitectura empresarial**.

1. Creá una capacidad y una aplicación. En la ficha de la aplicación elegí **Soporta**, seleccioná la capacidad y presioná **Vincular**.
2. Completá madurez, riesgo y criticidad para explorar el mapa de **Capacidades**. **Aplicaciones** clasifica por TIME con un umbral del 50 % en adecuación funcional y técnica. Los valores faltantes quedan sin evaluar.
3. Con **Nuevo TO-BE**, proyectá altas, retiros, cambios y vínculos. Cada escenario sigue los datos actuales salvo en los campos modificados. **Brechas** compara con AS-IS y permite revertir cambios individuales. El selector afecta solo a esta ventana. Las nuevas líneas base incluyen los escenarios, consultas y ciclos ADM.
4. En **Impacto**, ajustá sentido, profundidad y relación. Guardá la consulta para recalcularla o generá un diagrama fijo desde AS-IS.
5. En **TOGAF ADM**, creá ciclos con actividades por fase, responsables, fechas y artefactos. **Roadmap** muestra los períodos de iniciativas, paquetes de trabajo, brechas y entregables. **Gobierno** reúne decisiones, riesgos, estándares y alertas.

En **Plantillas** configurá herencia, estereotipos y cardinalidades por origen. El asistente de diagramas ofrece cuatro niveles C4 y una paleta ArchiMate ampliada. Son ayudas de modelado sin validación integral de los estándares.

En el lienzo, **Organizar** permite ajustar la cuadrícula, distribuir con ELK, alinear la selección, bloquear posiciones, cambiar capas y personalizar cada representación. Seleccioná un conector para agregar puntos o recuperar la ruta automática.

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

## Paquetes y caja de herramientas

- Arrastrá un paquete, diagrama o elemento en el explorador. Soltalo en el borde superior o inferior de una fila para ordenarlo antes o después (línea violeta). Soltalo en el centro para colocarlo dentro (fila resaltada). Si mantenés el cursor sobre una rama plegada, se abre. El orden se guarda con el proyecto y se comparte en la sala.

- **Doble clic** en un elemento del lienzo o el explorador para cambiar su nombre. **Enter** guarda y **Esc** cancela. El cambio se refleja en todas las vistas del mismo elemento.
- Con clic derecho en un elemento, elegí **Nuevo diagrama interno**, **Nuevo elemento hijo** o **Nuevo paquete**. Los elementos creados en un diagrama interno pertenecen al elemento que lo contiene. El menú de cada diagrama permite anidar otros diagramas. Arrastrá entradas del árbol sobre otro contenedor para moverlas o sobre **Proyecto** para llevarlas a la raíz.
- **↳** abre el diagrama interno principal; **⊞** muestra una vista previa en esa representación y **⊟** la contrae. Para editarlo en paralelo, usá **Abrir al lado**. Elegí el diagrama principal en **Propiedades → Diagrama interno**. Vincular uno existente conserva su ubicación original.
- Usá la ruta superior, las flechas de navegación o **Alt + ↑** para volver al diagrama superior. Para eliminar un contenedor, primero mové o eliminá sus hijos.

- En el explorador, usá **… → Nuevo diagrama** en un paquete y elegí el tipo. Para cambiarlo después, hacé clic en un espacio vacío del lienzo y usá **Propiedades → Tipo de diagrama**. Los proyectos anteriores usan **Libre**.
- Los elementos del lienzo aparecen debajo del paquete de su diagrama. **… → Nuevo elemento** permite crearlos sin dibujarlos. Arrastrar a otro paquete los mueve; arrastrar a otro lienzo crea una referencia al mismo elemento. Si un elemento antiguo no tenía paquete asignado, se usa el del primer diagrama que lo contiene.
- Abrí **Herramientas** en la barra superior. El modo automático sigue el diagrama activo. Podés cambiar de caja manualmente, buscar en todo el catálogo, marcar favoritos con la estrella y fijar hasta seis herramientas en la barra inferior con la chincheta.
- Hay 15 cajas: Libre, siete de UML, BPMN, Requerimientos, Análisis funcional, Testing, Base de datos, ArchiMate y Personalizada. Son paletas de modelado gráfico sobre el motor común de Trazo; no validan la totalidad de las normas UML, BPMN o ArchiMate.
- Arrastrá una forma o elegila y hacé clic en el lienzo. Para relacionar, elegí la relación y hacé clic en el origen y después en el destino. La flecha **↗** de un elemento seleccionado crea y vincula otro elemento o reutiliza uno existente. **Esc** cancela. **Patrones** inserta un CRUD, un flujo con decisión o un requerimiento con prueba.
- **Plantillas → Personalizar herramienta** configura categoría, orden, icono, tamaño, valores iniciales, cajas y relaciones permitidas. Los valores iniciales afectan a los elementos nuevos. Las plantillas son del proyecto; favoritos, recientes y accesos rápidos son locales.
- Los botones de exportación e importación de Herramientas intercambian un JSON con preferencias, tipos, campos y relaciones permitidas. Al importar se actualizan las definiciones con el mismo identificador, previa confirmación.

## Ventanas y perspectivas

- Arrastrá una pestaña al borde de otro panel para dividirlo o al centro para agruparlo. La zona violeta anticipa dónde se acoplará. Arrastrá la separación para ajustar el tamaño.
- Los botones de la derecha de cada grupo permiten hacer flotante la pestaña activa, abrirla en otra ventana para un segundo monitor y maximizar el grupo. Para mover una ventana flotante, arrastrá la barra superior. Para volver, usá **Acoplar**. También hay opciones con clic derecho en la pestaña.
- En un lienzo, **Ver dos diagramas** abre otro diagrama al lado. Si solo existe uno, te permite crear un segundo diagrama. Podés arrastrar un elemento de un lienzo al otro para reutilizarlo sin quitarlo del primero.
- **Ventanas** permite reabrir paneles, cambiar de perspectiva, bloquear el arrastre, guardar distribuciones con nombre y volver a la vista de modelado. Cerrar una pestaña no elimina el contenido del proyecto.
- Distribución y zoom se guardan en este navegador por proyecto o por sala y nombre de participante. En otro equipo se puede usar otra distribución. Las ventanas externas requieren permiso de ventanas emergentes del navegador.
- Atajos: **Alt+Mayús+V** abre Ventanas, **Alt+Mayús+M** maximiza o restaura el grupo, **Alt+Mayús+F** hace flotante el panel, **Alt+Mayús+R** vuelve a Modelado y **Esc** sale de la maximización.

## Modelado, trazabilidad y documentación

| Espacio | Uso |
| --- | --- |
| Especificaciones | Crear fichas independientes del lienzo, editar campos, comentar, filtrar, guardar vistas, asignar estados en lote e importar XLSX o CSV. |
| Trazabilidad | Recorrer relaciones por dirección, profundidad y tipo. Ver el primer camino a cada elemento, exportar impacto o generar un diagrama con las mismas referencias. |
| Matriz | Cruzar tipos de origen y destino. Seleccionar un tipo de relación para habilitar la edición. El porcentaje de cobertura se basa en orígenes con al menos un destino vinculado. |
| Plantillas | Definir tipos de elementos, prefijos, forma, color, campos adicionales y restricciones de origen/destino por relación. Los campos obligatorios faltantes aparecen en Indicadores. |
| Biblioteca | Publicar una selección para incorporar o actualizar otros proyectos manualmente. Guardar una estructura para nuevos proyectos, sin sus instancias ni conexiones. El catálogo es local al navegador y a la dirección usada. |
| Reportes | Armar documentos con variables, fragmentos y secciones ordenadas, filtrar por carpeta, ficha o tipo. Generar DOCX, HTML y PDF con el diálogo de impresión. Incluir un esquema del diagrama y descargarlo como PNG o SVG. |
| Indicadores | Revisar estados, posibles duplicados, campos obligatorios faltantes, elementos sin relaciones, descripción o diagrama. |
| Versiones | Comparar el modelo con una línea base, exportar las diferencias y restaurar una versión. La actividad reciente es un historial de trabajo, no una auditoría inmutable. |

### Ejemplo de trabajo

1. En **Especificaciones**, creá un requerimiento funcional y un caso de uso. En el flujo principal del caso de uso, ingresá un paso por línea. Expandí **Escenario** para generar actividades o un caso de prueba.
2. En **Matriz** elegí origen «Caso de uso», destino «Requerimiento funcional» y relación «Satisface». Presioná `+` en la celda correspondiente.
3. Desde el requerimiento abrí **Trazabilidad**, elegí las relaciones entrantes y generá el diagrama. La relación pertenece al modelo y se puede mostrar en varios diagramas. Quitar la representación de un diagrama conserva la relación global.
4. Guardá una línea base en **Versiones** antes de modificar las fichas.
5. En **Reportes**, filtrá por tipo y usá **Documento por secciones** para agregar una sección por grupo. Sin secciones se utiliza directamente la selección actual. El cuerpo se repite por elemento, con la primera línea como título. Ejemplos: `{{codigo}}`, `{{campo:Flujo principal}}`, `{{#responsable}}Responsable: {{responsable}}{{/responsable}}`.

### Importación

La primera fila del CSV o de la primera hoja XLSX contiene los encabezados. `Nombre` es obligatorio. Se reconocen `Código`, `Tipo`, `Descripción`, `Estado`, `Prioridad`, `Responsable` y los nombres de los campos personalizados. Si falta `Tipo`, se usa el tipo seleccionado al crear elementos. La importación se confirma en bloque y rechaza códigos repetidos.

### Comprobaciones

Ejecutá `npm.cmd test` y `npm.cmd run build`. Los proyectos antiguos se migran al abrirlos: los IDs de las conexiones pasan a ser IDs de relaciones y las vistas mantienen sus posiciones y puntos de conexión.

## Datos

Los proyectos locales se guardan en IndexedDB del navegador para la dirección exacta indicada arriba. Para editar en varias pestañas usá una sala. Antes de borrar datos del navegador o cambiar de equipo, usá **Exportar**.

Las salas se guardan en `.trazo/rooms.sqlite` en el equipo anfitrión. `TRAZO_DATA` permite elegir otro directorio y `PORT` otro puerto. Para respaldar todas las salas, detené el servidor y copiá la carpeta completa. El navegador conserva una caché de cada sala. Si se interrumpe la conexión durante la edición, conservá la pestaña abierta hasta recuperar el indicador **En vivo**.

`src/live.ts` sincroniza con Yjs por entidad y propiedad. Dos ediciones simultáneas de la misma propiedad se resuelven a un único valor; no hay edición letra por letra. El bloqueo por arrastre es visual y cooperativo. `server.mjs` recibe cambios por WebSocket y persiste únicamente los del modelo. Los cursores y posiciones transitorias se transmiten por Awareness. `src/Canvas.tsx` adapta el modelo a React Flow y `src/main.tsx` gestiona la sesión y los paneles.
