# HexDreams IRC 0.40.0-beta.20 · Campana roja, enlaces e Info de sala

Info de sala ejecuta /msg chan info #sala en la red seleccionada y abre la conversación del servicio Chan, donde se reciben sus respuestas. Se conserva Agregar a favoritas para la sala actual.

Los enlaces HTTP/HTTPS son clickeables y se abren en el navegador predeterminado. Se conservan los colores/estilos IRC, incluso cuando un enlace cruza varios fragmentos de formato. No se ejecutan otros protocolos ni se convierte texto en HTML.

Una campana roja junto a la amarilla reúne los eventos de Notify y los avisos de seguimiento. Tiene contador, marcado de lectura y vaciado independientes. La campana amarilla conserva las menciones, Notice, invitaciones y problemas de conexión.

Seguimiento avisa cuando encuentra coincidencias nuevas de nick, host o ident, y cuando observa cambios de nick/host de conexiones seguidas. Las observaciones WHO repetidas sin cambios no generan alertas nuevas. Un host/vhost o ident compartido sigue siendo solo un criterio de coincidencia, no una identificación personal. No se añaden barridos globales ni nuevas consultas por estas alertas.

Notify advierte cuando recibe el cambio NICK de un usuario seguido a Guest seguido de números. Conserva el nick observado anterior y el host/vhost recibido. La causa se indica como no confirmada: el cambio por sí solo no demuestra que se haya usado un nick registrado. Si la red no entrega el cambio NICK, no se inventa una relación entre usuarios por compartir host.

Los botones de acción de configuración usan el estilo violeta de Guardar en un formato compacto. Sonido de Notify se mueve a Sonido y se retira de Notify y de su administrador; se conservan los valores guardados. Los avisos flotantes de seguimiento pueden configurarse en Notificaciones.

El arranque solo marca la interfaz como preparada después de cargar sus módulos finales, evitando accesos prematuros a funciones en el ejecutable empaquetado.

Portable Windows x64. Extraer todo el ZIP y abrir HexDreamsIRC.exe. No necesita instalación. Los addons existentes, incluido Control PV v92, se conservan sin reinstalarlos.
