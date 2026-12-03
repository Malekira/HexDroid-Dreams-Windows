# HexDreams IRC 0.40.0-beta.27 · Recuperación de salas y regreso tras restaurar

La recuperación inicial de las salas cuenta mensajes de conversación, para que las entradas y salidas de una sala muy activa no ocupen las 50 filas y dejen el panel vacío. La búsqueda del índice admite diferencias de mayúsculas en nombres de salas antiguos.

La recarga puede completar el historial desde los archivos HTML y TXT de esa misma sala y red, incluso si faltan mensajes en SQLite. Lee desde el final por bloques, sin limitarse al día actual ni modificar los logs existentes. Conserva los colores disponibles, distingue mensajes repetidos y evita duplicar los que también aparecen en el índice. La cantidad configurada solo limita la recuperación inicial: las líneas nuevas de la sesión se conservan. Cambiar la cantidad recargada actualiza la recuperación sin borrar las líneas nuevas.

Se corrige Volver a la aplicación al terminar una restauración. El botón solicita una recarga controlada al proceso de escritorio y permite volver a intentarlo si la solicitud falla. No requiere cerrar y abrir el programa manualmente. Se mantiene la protección contra escrituras viejas que puedan sobrescribir lo restaurado.

Incluye la recuperación de hosts de Notify de beta.26. Portable Windows x64: extraer todo el ZIP y ejecutar HexDreamsIRC.exe. Se conservan configuración, historiales y addons existentes.
