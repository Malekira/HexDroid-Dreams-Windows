# HexDreams IRC 0.40.0-beta.34

Corrección del editor de topic:

- Cargar un topic y aplicarlo sin editar conserva su contenido IRC original, incluidos colores, negrita y códigos numéricos, sin reconstruirlos desde la vista previa.
- Copiar un topic completo desde el área del topic o su editor conserva el contenido IRC original dentro de HexDreams. El portapapeles mantiene también el texto normal y HTML para otras aplicaciones.
- El pegado de HTML con formato usa cambios incrementales: cambiar de color ya no reinicia y repite innecesariamente la negrita y los demás estilos. No se añaden espacios de cierre de bloques ni reinicios finales innecesarios.
- Se conserva Deshacer en el pegado. Se comprueban también textos que empiezan con números, comas y cambios de fondo para evitar confundirlos con códigos de color.
- Prueba con servidor IRC local: un topic de 330 bytes conserva exactamente esos 330 bytes después de copiar y pegar, y se envía correctamente. Un contenido real de 331 bytes sigue rechazándose cuando la red admite 330.

Esta entrega corrige el topic; conserva los límites reales de la red y las funciones anteriores. Extraer todo el ZIP y ejecutar HexDreamsIRC.exe.
