# Estado actualizado · 6 de diciembre de 2026

Los dos pendientes de esta auditoría (WHOIS compacto y distribución de UNO v3 en Extras) se incorporan en beta.29. También se implementan los nuevos pedidos autorizados: fotos por cuenta autenticada y silueta, modos en dos columnas, Autoaway con nick, comandos y /hop, color y ancho del topic, Eventos, consulta persistente de nicks e idle mediante WHOX. Véase RELEASE-NOTES.md para el alcance final. Las comprobaciones con Electron y servidor IRC local cubren los casos de cuenta Hannii con nick Hanny/NoToyXD, cierre de sesión, comandos durante Autoaway, PART/JOIN e idle sin WHOIS.

---

# Auditoría de pedidos · 3 de diciembre de 2026

Revisión de los pedidos de la conversación contra el código actual, las diferencias locales y el contenido del commit publicado de **HexDreams IRC 0.40.0-beta.28** (`6ad0458`). La rama también contiene los addons autónomos UNO v2/v3 publicados por separado. Esta revisión no genera ni publica un portable nuevo.

## Pendientes confirmados

1. **Publicar los botones compactos de WHOIS.** El ajuste está implementado localmente en `src/pending-ui.css`: acciones de 96 × 28 px en dos columnas, volver a Usuarios compacto y estados activos conservados. Pasan las pruebas de WHOIS y del perfil adaptable. El cambio aún no está incluido en el portable beta.28.
2. **Actualizar Extras e instrucciones del próximo portable.** beta.28 incluye `UNO_Basico_v1.hex`, que llama al motor integrado, y su menú original está declarado en Scripts. El cambio de ese archivo a Juegos está preparado en la copia de trabajo. El addon auténticamente autónomo `UNO_Completo_v3.hex` ya está disponible por separado y declara Juegos → UNO, pero aún no forma parte del ZIP del programa beta.28. Debe incluirse con su manual, distinguiéndolo del lanzador anterior para evitar confusión.

No se identificó otro pedido funcional de esta conversación que falte implementar en los componentes revisados. Esto no equivale a una garantía de ausencia de fallos ni a una nueva prueba sobre redes IRC de producción.

## Pedidos contrastados

| Pedido | Estado y evidencia principal |
| --- | --- |
| Host/vhost de Notify, recuperación tardía y cambios a Guest | Implementado: `services/presence.js`, `presence-hosts.js`, `runtime.js`; pruebas `presence-hosts`, `presence`, `notify-feed`. |
| Login antes de las salas y primer mensaje sin quedar detrás de tareas automáticas | Implementado: `services/sessions.js`, `background-irc.js`; pruebas de inicio y `background-irc.test.js`. |
| Tabla de Scripts con columnas alineadas, acciones compactas y carpeta abajo | Implementado: `advanced-ui.js`, `pending-ui.css`; prueba de las cinco columnas. |
| Submenús hacia la derecha para cualquier addon | Implementado: `addon-menu-ui.js`, `scripts/menu-catalog.js`, `script-menu-ui.js`, `mirc-menu-ui.js`; pruebas de menú general y addons. |
| Control PV, autoaceptados, importar/exportar y mensajes pendientes al historial | Implementado en addon compatible v92 y servicios mIRC; `mirc-held-history.test.js`, pruebas de v92 y Electron. |
| Recordar carpeta de scripts y carpeta predeterminada | Implementado: `services/script-locations.js`, `runtime.js`, `scripts/package-artifacts.js`. |
| Selector de red compacto, conectar al lado y Agregar red sin perfiles | Implementado: `pending-ui.css`, `version29-ui.js`, `version30-ui.js`; prueba de alta sin redes y reapertura tras cancelar. |
| Notify alineado, título sin aspecto de botón y filtro compacto | Implementado; pruebas de encabezado y de decoración del chat. |
| Acerca de con logo grande y By DramatiiK Dreams | Implementado: `renderer.js`, `pending-ui.css`; prueba de marca y logo. |
| Notice, Notify, General y Sonido reorganizados | Implementado; prueba de todas las opciones de sonido y de avisos independientes. |
| Fotos/iniciales fuera de selección y arrastre | Implementado: `pending-ui.css`; prueba de decoración no seleccionable. |
| Info de sala mediante Chan y favoritas desde sala/listado | Implementado: `room-info-ui.js`, `room-controls.js`, `pending-ui.css`; prueba de comando y favoritas sin permisos de operador. |
| Invitaciones como alertas y copia opcional en PV del remitente | Implementado: configuración y `services/runtime.js`; prueba de opciones independientes. |
| Enlaces HTTP/HTTPS clickeables con formato IRC | Implementado: `links-ui.js`; prueba del puente al navegador. |
| Advertencia para Notify/seguimiento, estados neutros sin avisos y filas sin red/sala | Implementado: `watch-notifications-ui.js`, `pending-ui.css`; pruebas de contadores, lectura y registros separados. |
| Botones discretos y coherentes; guardar/aceptar a la derecha | Implementado en configuración y diálogos; `pending-ui.css`, pruebas de acciones y disposición. Excepción pendiente de publicación: tamaños de WHOIS descritos arriba. |
| Restaurar respaldos con progreso y volver a la aplicación | Implementado: `backup-stream.js`, `runtime.js`, `revision-ui.js`, `main.js`; pruebas de progreso y restauración. |
| Respaldos grandes e historial HTML con colores | Implementado: pruebas de más de 100 000 mensajes y 50 MB, integridad, HTML y TXT antiguo. SQLite se conserva como índice; no se afirma que todos los datos históricos antiguos tengan colores recuperables. |
| Recuperación del log de #chat | Implementado: `recent-history.js`, `history.js`, `advanced-ui.js`; combina índice y logs, conserva mensajes nuevos y filtra eventos al contar filas de salas. |
| Topic con pegado de colores, códigos y vista previa compacta | Implementado: `room-settings-ui.js`, `topic-editor.js`, `pending-ui.css`; pruebas del panel de moderación y editor. |
| Menú de moderación después de bajar OP; Subir/Bajar y cierre alineado | Implementado: `room-settings.js`, `room-settings-ui.js`, `user-features.js`, estilos; prueba del panel moderado. |
| Perfil: Abrir PV, Notify, Ignorar, Silenciar, Mencionar, WHOIS e Invitar | Implementado; estados activos, columna derecha y paso a una columna al estrechar; prueba específica del perfil. |
| WHOIS seguido de WHOWAS si el usuario no está | Implementado; pruebas de consulta/fallback y presentación. |
| Importar/exportar diccionario | Implementado: `dictionary-files.js`, `writing.js`, `writing-ui.js`, `runtime.js`; pruebas de formato, mayúsculas y reglas desactivadas. |
| Notice saliente duplicado y respeto de destinos | Implementado: `commands.js`, `advanced-irc.js`, `notice-policy.js`; pruebas de eco con/sin etiqueta y destinos. |
| Herramientas y Apariencia; retirar Ver/Comandos superiores e Historial de Herramientas | Implementado: `navigation-ui.js`; pruebas de jerarquía y menús. La configuración del historial permanece disponible. |
| UNO completo, cartas, color al jugar, maximizar, controles discretos y siguiente ronda | Entregado separadamente como addon autónomo v3; no requiere otro motor UNO. Las partidas de v3 son locales, no por IRC. Falta actualizar su distribución dentro del próximo portable. |

## Validación ejecutada durante esta auditoría

- `npm test`: **440 aprobadas**, sin fallos.
- Selección de `test/ui/interface.spec.js`: **14 aprobadas**, sin fallos. Incluye WHOIS, menús, scripts, sonido, respaldo, moderación, invitaciones, enlaces, advertencias, alta sin redes y perfil adaptable.
- Los controles de UNO v3 también cuentan con sus pruebas de reglas, interfaz y Electron realizadas en su entrega; no se confunden con una compilación nueva del programa principal.

## Límites y anotaciones antiguas

Los documentos `PENDIENTES-APROBADOS.md` y `CAMBIOS-APROBADOS-BETA10.md` conservan párrafos históricos que describen tareas como pendientes. Varias fueron implementadas en entregas posteriores; no deben interpretarse aisladamente como trabajo actual sin hacer este contraste.

La recuperación de hosts está implementada y probada con respuestas IRC simuladas, incluidas respuestas tardías y fallback USERHOST → WHO/WHOX. Si la red no facilita un host y no existe una identidad previamente confirmada, el cliente no puede inventarlo. La confirmación del caso concreto del usuario en la red real sigue siendo una validación de campo, no una funcionalidad ausente demostrada por esta auditoría.

## Validación de beta.29

- 450 pruebas unitarias completas aprobadas; 40 pruebas de comandos/protocolo y nuevos requisitos aprobadas tras revisar también /quit.
- Electron completo: apertura, formato, configuración, multimedia, fotos, historial, respaldo, restauración, scripts y conexión aprobados.
- Electron específico: cuentas y logout, Autoaway, WHOX, Eventos y archivo de nicks; Notify con recuperación de host; alertas del sistema y WHO automático aprobados.
- La consulta de idle requiere soporte WHOX anunciado por el servidor. No se intenta obtenerlo con WHOIS sin permiso ni se inventa un valor si la red no lo facilita.
- Batería completa de interfaz: **149 aprobadas**, sin fallos. Se verifican adicionalmente retirada de avatar en caché y alineación superior de los botones de modos.
