# HexDreams IRC 0.40.0-beta.35

Implementación de los cinco pendientes de interfaz:

- Fotos automáticas: se conserva la resolución hasta 512 píxeles, sin ampliar imágenes pequeñas y manteniendo la proporción. Se evita ampliar una miniatura de 96 píxeles en WHOIS y el panel de usuario.
- WHOIS y perfil: Estado se muestra con su formato IRC y, si no está publicado, «No facilitado».
- Metadatos: ventana compacta con selector de red/cuenta, pestañas Perfil e IRC, Estado y Biografía junto al nombre y la foto; perfil web opcional plegable y un único Guardar perfil. Todos los datos continúan guardándose por red.
- Topic: altura reducible hasta una línea de 17 píxeles, mediante arrastre o teclado (Inicio), y persistencia al reiniciar.
- Ventanas flotantes: controles discretos de minimizar, maximizar/restaurar y cerrar; redimensionamiento y movimiento desde la cabecera. Minimizar libera el bloqueo modal y conserva el contenido; las ventanas minimizadas se recuperan desde la barra inferior.
- Se conserva la corrección de topic de beta.34: copiar y pegar no infla el contenido IRC original.

Validación: pruebas de resolución de imagen, persistencia por red y publicación real de METADATA/SETNAME, minimizar/restaurar sin perder datos, topic de una línea, suite de interfaz y ejecutable Windows empaquetado.
