# Trazo Cloud

El cliente cloud se compila en `dist-cloud/`. El cliente local sigue en `dist/` y usa `server.mjs`. No subas `.trazo/`, `.wrangler/` ni `.dev.vars` a Git.

## Probar en tu PC

Desde la raíz de Trazo, con Node 22 actualizado:

```powershell
npm.cmd ci
npm.cmd run cloud:dev
```

Wrangler aplica las migraciones de D1 **localmente** y sirve http://127.0.0.1:8787. Sin configuración aparece la pantalla de acceso pendiente. Para usar Google, registrá el origen exacto en el cliente web y creá `.dev.vars` en la raíz:

```dotenv
GOOGLE_CLIENT_ID=tu-id.apps.googleusercontent.com
ADMIN_EMAIL=tu-correo@example.com
```

Reiniciá Wrangler después de cambiar los valores. Para las pruebas sin Google, `npm.cmd run cloud:build` y `npm.cmd run cloud:test` usan un Worker empaquetado y sesiones de prueba en una base aislada de Miniflare. No hay ruta de acceso de prueba en el Worker.

## Publicación en Workers Free

1. En Cloudflare, elegí el subdominio `workers.dev` de tu cuenta y creá una base D1 llamada `trazo`. Anotá el ID de la cuenta y el UUID de la base. El UUID de ceros en `wrangler.json` es solo para emulación.
2. En Google Auth Platform, configurá la pantalla de consentimiento y creá un cliente OAuth **Aplicación web**. Agregá `https://trazo.<tu-subdominio>.workers.dev` a **Orígenes autorizados de JavaScript**, sin barra final. Si la aplicación está en pruebas, agregá las cuentas habilitadas como usuarios de prueba. Se usa Google Identity Services, sin secreto de cliente ni URI de redirección.
3. En GitHub → Settings → Secrets and variables → Actions, agregá como **Variables** `CLOUDFLARE_ACCOUNT_ID`, `TRAZO_D1_ID`, `GOOGLE_CLIENT_ID`. Como **Secrets**, agregá `ADMIN_EMAIL` y `CLOUDFLARE_API_TOKEN`. Creá el token en Cloudflare limitado a la cuenta de Trazo con edición de Workers Scripts y D1. No pegues el token en código ni en conversaciones.
4. Cuando esté todo listo, definí la variable `TRAZO_DEPLOY` con valor `true`. Ejecutá **Actions → Trazo Cloud → Run workflow** sobre `main`. Los siguientes pushes a `main` publicarán solo si pasan las pruebas. Quitá la variable para volver a ejecutar solo la verificación. La primera publicación aplica las migraciones remotas, crea el Worker y vincula `ProjectRoom` con SQLite.
5. Ingresá con el correo administrador, creá un espacio y habilitá al segundo usuario. Compartile el enlace manualmente. Probá la edición con dos navegadores y revisá el uso real en Cloudflare.

## Datos y permisos

- En **Mis proyectos → Acceso al espacio**, el propietario puede designar administradores. Ambos gestionan personas, grupos, solicitudes y permisos. La auditoría muestra los últimos 100 eventos de administración, apertura y primera modificación por conexión. Cambiar `ADMIN_EMAIL` no borra membresías anteriores.
- **Personas**: elegí Lector para consulta y exportación, Revisor para agregar comentarios, Modelador o Arquitecto para editar. El rol aplica a todos los proyectos por defecto. Para compartir uno solo, elegí **Solo proyectos asignados** y habilitalo en **Permisos**. Google verifica la identidad; iniciar sesión por sí solo no habilita proyectos. En **Solicitudes** podés copiar un enlace de solicitud, aprobar o rechazar.
- Las reglas personales prevalecen sobre los grupos del mismo nivel. Entre grupos se aplica el mayor permiso. Los administradores y propietarios mantienen acceso completo. Solo se abre un proyecto si su permiso lo permite. Los permisos de paquete se heredan del ancestro más cercano y controlan escritura y comentarios, no visibilidad. Las relaciones requieren acceso de edición en ambos extremos. Las cuentas con restricciones de paquete no pueden modificar la configuración global, las versiones ni usar deshacer/rehacer. Para información confidencial usá proyectos separados.
- **Correo opcional**: si ya tenés un remitente verificado en Resend, configurá `RESEND_API_KEY` e `INVITE_FROM` mediante `npx wrangler secret put NOMBRE -c wrangler.deploy.json`. Al habilitar usuarios se intentará enviar una invitación automática. Sin proveedor o si falla se ofrece un enlace para redactar desde el correo propio. No se necesita proveedor para usar solicitudes o habilitar personas.
- Google identifica al usuario. Las sesiones de Trazo duran 24 horas. D1 contiene usuarios, membresías, sesiones y el catálogo. Cada proyecto tiene un Durable Object que almacena actualizaciones Yjs y compacta su historial técnico. La presencia se transmite sin grabarse. Las líneas base e historial del modelo son parte del documento.
- Usá **Exportar proyecto JSON** en el servidor local y **Importar JSON** en la nube para crear una copia independiente. Para volver, exportá desde la nube e importá localmente. Los puertos y dominios tienen almacenamiento separado. Las salas locales no se migran automáticamente.
- Con una sala abierta, Yjs guarda cambios en IndexedDB por cuenta y proyecto y los sincroniza al reconectar. Abrir la aplicación requiere conexión y una sesión vigente. Cerrar sesión no borra la caché del dispositivo; en computadoras compartidas usá perfiles de navegador separados.
- El objetivo es Workers Free para dos usuarios. No requiere R2 ni un dominio propio. El alta limita el modelo a 16 MiB codificados; el tamaño práctico depende de los límites de CPU y memoria. Si se agota una cuota, pueden interrumpirse operaciones. Conservá exportaciones JSON de los modelos importantes.
