# HexDreams IRC 0.40.0-beta.24 · Respaldos e historial HTML

Se corrige la restauración para impedir que las escrituras pendientes de la interfaz sobrescriban la configuración recuperada al desconectarse. La ventana muestra progreso, errores y un resultado explícito; al terminar la restauración, Volver a la aplicación recarga la configuración restaurada.

Los nuevos respaldos .hdb se comprimen y procesan por bloques, sin los antiguos límites de 100.000 mensajes y 50/64 MB. Incluyen los mensajes de SQLite y los archivos HTML/TXT al marcar historial. Se verifica el cierre y la integridad del respaldo antes de aplicarlo; los respaldos JSON anteriores siguen admitidos. La restauración usa una transacción para los mensajes y conserva redes ajenas al respaldo.

Los nuevos logs se guardan como HTML legible con colores y estilos IRC visibles. El visor conserva su diseño y lee el formato HTML, además de los TXT anteriores. SQLite sigue siendo el índice para búsquedas y recarga rápida; los HTML incluyen registros estructurados además de su presentación. La exportación HTML o ZIP del historial también se realiza por bloques e incluye los archivos legibles y los mensajes anteriores disponibles en el índice.

Las salas incorporan una estrella para agregar o quitar favoritas; en el listado queda a la derecha. El menú y el panel de una sala que moderaste permanecen al bajar +o durante esa estancia. Subir @ solicita OP al servicio configurado; Bajar @ envía -o. Los cambios que requieren permisos actuales siguen sujetos a los permisos del servidor.

Incluye los cambios del topic de beta.23. Portable Windows x64: extraer todo el ZIP y ejecutar HexDreamsIRC.exe. Se conservan configuración, historiales y addons existentes.
