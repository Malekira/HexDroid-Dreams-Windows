# HexDreams IRC 0.40.0-beta.27 · Historial, restauración y ajustes de interfaz

La recuperación inicial de las salas cuenta mensajes de conversación, para que las entradas y salidas de una sala muy activa no ocupen las 50 filas y dejen el panel vacío. La búsqueda del índice admite diferencias de mayúsculas en nombres de salas antiguos.

La recarga puede completar el historial desde los archivos HTML y TXT de esa misma sala y red, incluso si faltan mensajes en SQLite. Lee desde el final por bloques, sin limitarse al día actual ni modificar los logs existentes. Conserva los colores disponibles, distingue mensajes repetidos y evita duplicar los que también aparecen en el índice. La cantidad configurada solo limita la recuperación inicial: las líneas nuevas de la sesión se conservan. Cambiar la cantidad recargada actualiza la recuperación sin borrar las líneas nuevas.

Se corrige Volver a la aplicación al terminar una restauración. El botón solicita una recarga controlada al proceso de escritorio y permite volver a intentarlo si la solicitud falla. No requiere cerrar y abrir el programa manualmente. Se mantiene la protección contra escrituras viejas que puedan sobrescribir lo restaurado.

Incluye la recuperación de hosts de Notify de beta.26. Portable Windows x64: extraer todo el ZIP y ejecutar HexDreamsIRC.exe. Se conservan configuración, historiales y addons existentes.

## Interfaz y funciones pendientes

- Herramientas reúne Visor de logs, Diccionario, Nick Completion, comandos y Seguimiento de usuarios. Se eliminan los menús superiores Ver y Comandos. Historial no aparece en Herramientas.
- Apariencia reúne temas, fuentes, apariencia de sala, visibilidad de los dos paneles y Ventanas.
- Botones de configuración compactos y oscuros. La tabla de Scripts conserva columnas alineadas y Eliminar en una línea; Abrir carpeta de scripts queda debajo de las listas.
- Perfil con Notify, Ignorar y Silenciar en la columna derecha y color activo. Los controles pasan a una columna al reducir el panel. Invitar permite elegir una sala de la misma red.
- Importar y exportar diccionario en JSON conserva formato, reglas desactivadas y distinción de mayúsculas. Importar combina las entradas y valida el archivo antes de guardar.
- Notice saliente respeta los destinos elegidos y concilia su eco del servidor, evitando duplicarlo en el privado del destinatario.
