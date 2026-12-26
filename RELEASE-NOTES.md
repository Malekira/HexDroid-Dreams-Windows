# DreamsIRC Windows 3.9.4

- Juegos bajo demanda: motores e interfaces se cargan al activarlos; los desactivados no crean temporizadores ni procesan eventos IRC. Desactivar un addon detiene su motor y su reloj. Ta-Te-Ti integrado se activa al abrirlo y las invitaciones requieren tener el juego activo.

- Fluidez con salas grandes y addons: INPUT y el eco propio tienen prioridad sobre eventos pendientes; se cede tiempo entre trabajos sin ejecutar simultáneamente el mismo motor ni cruzar cambios de configuración. Los hooks NUMERIC y RAW necesarios siguen disponibles.
- Eventos IPC por lotes, con distribución local en la interfaz. Mensajes, avisos y listas se refrescan sin reconstruir en cada llegada la cabecera, el perfil y el cuadro de escritura. Se reutilizan las filas visibles y se omiten listas idénticas después de cambios transitorios.
- La vista dibuja mensajes y eventos recientes con un botón para ver anteriores; los datos de la conversación y el historial siguen disponibles. Deduplicación por índices, sin recorrer todo el historial por mensaje.
- Nicks y registros HTML se escriben por lotes; se reutilizan consultas de host durante ráfagas y la limpieza SQLite no se repite por cada evento. Se vacían los lotes al consultar, exportar, restaurar y cerrar.
- Caché SQLite de fotos y miniaturas entre sesiones, con separación por red/cuenta/URL, límite de almacenamiento, caché de 404 y revalidación HTTP. Las URLs automáticas no cambian cada minuto. Un enlace nuevo de metadatos sigue teniendo prioridad; no se asignan fotos sin cuenta autenticada.
- Los flags r de WHO/WHOX y 307 se registran como información; no se inventan cuentas a partir del nick. Se conservan la espera de autenticación y la posibilidad de confirmación tardía, con diagnóstico de tiempos de inicio.
- Prueba real nueva: 2001 usuarios, addons .hex y mIRC activos, WHOX y miles de eventos continuos mientras se escriben y envían seis textos completos. Se verifica también que la cola termine y llegue el mensaje final.

# DreamsIRC Windows 3.9.3

- Instalador por usuario para Windows x64, accesos directos y desinstalación. Conserva la carpeta de datos de las versiones portátiles, redes, cuentas, ignorados, historial y complementos.
- Ayuda → Buscar actualizaciones: comprobación automática después del arranque y diaria; descarga, progreso y reinicio para instalar mediante acciones explícitas. No se instala al cerrar normalmente.
- Distribución de versiones estables desde GitHub Releases con electron-updater, comprobación de integridad del instalador y recuperación ante errores de descarga.
- Se mantiene el ZIP portátil; permite descargar el instalador para habilitar la actualización integrada.
- Pruebas de instalación real, descarga válida y corrupta, reinstalación, conservación de datos y controles de actualización.

# DreamsIRC Windows 3.9.2

- Salas grandes: lista de usuarios con filas visibles y scroll completo, búsqueda sobre toda la lista y navegación por teclado. También se limita la lista de las ventanas en mosaico.
- Las fotos actualizan sus imágenes sin reconstruir el historial; se cargan las de usuarios visibles, interlocutores recientes y perfiles abiertos. Los datos repetidos no invalidan fotos ya cargadas.
- Los cambios de roster se agrupan y las ráfagas IRC se procesan por tandas, cediendo tiempo para escribir y enviar mensajes. Los estados individuales de usuarios no provocan redibujados completos del chat.
- Ctrl + + (también Ctrl + =) aumenta la letra del chat; Ctrl + − la reduce. Se conserva el tamaño al reiniciar y no se modifica el zoom de la aplicación.
- Fotos: un enlace válido de metadatos tiene prioridad. Si no hay enlace utilizable, se emplea el método anterior (datos de perfil/proveedor de la red/plantilla). Una descarga fallida de un enlace válido no activa el respaldo. Sigue siendo necesaria una cuenta autenticada.
- Comprobaciones nuevas: 2000 usuarios en Chromium; 2001 usuarios, 1500 respuestas WHOX y mensajes mientras se escribe en Electron; conservación de todas las líneas IRC al ceder tiempo al envío.

Sigue pendiente identificar la consulta web de los datos adicionales del perfil de VicioChat; se necesita la URL de la página donde se abre esa ficha. No se incorporan endpoints sin confirmar.

# DreamsIRC Windows 3.9.1

- Fotos: los perfiles abiertos en WHOIS o en el panel lateral participan en la cola de fotos aunque el usuario no esté en la sala activa. El perfil se refresca al completarse la descarga. Se verifica expresamente Ozuna desde Status, con una lista de usuarios vacía, distinguiendo la foto real de la silueta.
- Ignorados: archivo persistente independiente por red, recuperación cuando cambia el identificador del perfil y protección frente a guardados atrasados de la interfaz. Las distintas identidades de una misma red comparten su lista; otras redes permanecen separadas.
- Inicio: se espera la carga del sistema y de la interfaz antes de conectar. Los comandos de identificación se ejecutan primero y se espera confirmación real del login; después se ejecutan los comandos personalizados y finalmente los JOIN. Contactos, fotos y descubrimiento quedan en segundo plano.
- Perfiles: se muestran género, intereses, intención, descripción, país, registro y verificación cuando el servidor entrega esos metadatos. Una cuenta autenticada no se presenta automáticamente como verificada.
- Pendiente de información: identificar la consulta web concreta que trae los campos adicionales del perfil de VicioChat. No se han inventado URLs de API ni datos ausentes. Se solicitó la dirección del cliente web donde se abre la tarjeta de Ozuna.

# DreamsIRC Windows 3.9

- Fotos: se conservan las cuentas autenticadas que el servidor confirma antes de terminar el registro IRC (900 antes de 001). La interfaz recibe los datos de la conexión actual, sin reutilizar cuentas de conexiones anteriores.
- Se aplazan las descargas durante la conexión para evitar solicitar fotos desde una plantilla equivocada antes de reconocer la red.
- VicioChat también se reconoce por NETWORK o por el nombre anunciado por el servidor, además del dominio configurado. La foto continúa asociada a la cuenta al cambiar el nick y se retira al cerrar sesión.
- Versión visible 3.9, paquete 3.9.0 y publicación estable sin «beta» ni marca de versión de prueba.

# DreamsIRC Windows 0.40.0-beta.39

- Fotos por red: proveedor VicioChat basado en MD5 de la cuenta autenticada en minúsculas. Las URLs HTTPS publicadas mediante IRC METADATA admiten proveedores independientes. Se mantienen la asociación por cuenta, el aislamiento por red, el borrado de avatar y la carga en segundo plano.
- Multimedia: reconoce grabaciones con la etiqueta de voz de VicioChat y enlaces de audio, video, GIF e imágenes/stickers. Reproducción en el mensaje tras pulsar el control; sin autoplay. YouTube usa un reproductor con privacidad mejorada. Las descargas validan formato, tamaño y destinos públicos.
- Selector inferior: resalta mensajes pendientes de otras redes; las menciones reciben un color destacado. El desplegable incluye los contadores por red y el aviso se limpia al leer.
- Contactos izquierdo: las rayitas divisoras permiten cambiar su altura con ratón o teclado; botón para compactar/restaurar y tamaño guardado.
- Panel derecho Contactos: minimizar/restaurar en una columna estrecha, lista con scroll y preferencia guardada en configuración.
- Salas cerradas: eventos tardíos de mensajes, usuarios, topic y JOIN no vuelven a abrirlas. Una solicitud real de JOIN permite reabrirlas, incluido autojoin al reconectar.
- Nombre visible y metadatos de producto: DreamsIRC Windows. Se conservan las rutas de datos existentes.
- AGENTS.md documenta que los cambios requieren una orden explícita del usuario.

El nuevo logo enviado como imagen en la conversación todavía no se incorporó: falta el archivo PNG descargable. Se mantiene el recurso existente.

# DreamsIRC para Windows 0.40.0-beta.38

Implementación de todos los pendientes anotados:

- Nicks anteriores: los avisos automáticos se generan únicamente a partir de una entrada JOIN real de otro usuario y se muestran en la sala correspondiente. WHO, WHOIS, carga inicial de usuarios y cambios de nick siguen alimentando el historial, sin producir avisos de entradas repetidos.
- Clic derecho → Ver nicks: consulta directa del historial del usuario seleccionado, también si ya estaba conectado o la red está desconectada.
- Fotos: decodificación y reducción en un trabajador separado de IRC y de la interfaz, con una sola carga automática simultánea. Los mensajes conservan prioridad al entrar a salas y las consultas WHOIS/WHOWAS suspenden las tareas secundarias hasta finalizar o vencer su espera.
- Panel izquierdo: borde de ajuste visible también en ventanas estrechas; arrastre y teclado para cambiar el ancho de todo el panel, conservando la preferencia al reiniciar.
- Contactos reemplaza el nombre visible Notify en el panel, botones, menús, configuración y avisos. Se conservan las claves internas de configuración para mantener listas y preferencias existentes.
- Nombre del programa: DreamsIRC para Windows; ejecutable DreamsIRC.exe y ZIP DreamsIRC. Se mantienen las ubicaciones de datos e historial anteriores para cargar la configuración existente.
- Selector inferior de red: menú desplegable sobre el bloque de foto, nick y conexión, con selección por teclado y cierre al pulsar fuera; ya no abre una ventana flotante.
- Caídas de conexión: las salas y los privados conservan mensajes y borradores. Al cerrar el Status de una red desconectada se eliminan sus ventanas; las demás redes continúan abiertas.

Se conserva la corrección de Autoaway de beta.37 y el botón WHOIS de Control PV.

Validación: pruebas de JOIN frente a WHO/WHOIS, consultas manuales de nicks, caída de conexión y cierre por Status, panel ajustable, menú de redes, trabajador de imágenes y prioridad de mensajes/WHOIS con fotos lentas; suite de lógica, interfaz y ejecutable Windows empaquetado.
