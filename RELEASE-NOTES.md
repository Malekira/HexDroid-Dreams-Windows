# HexDreams IRC 0.40.0-beta.30

- Herramientas → Metadatos permite editar los datos del perfil web (ubicación, sexo, edad y foto), el nombre real y la URL de foto de la cuenta, además de consultar, editar y quitar claves IRC METADATA propias.
- Campos específicos Estado y Biografía, publicados como status y bio. Todos los metadatos, incluidas las claves personalizadas, se guardan por red y se vuelven a publicar al conectar cuando el servidor admite METADATA. Las redes conservan valores independientes; también se pueden preparar cambios estando desconectado.
- Las respuestas del servidor confirman los cambios de claves. Si la red no admite SETNAME, el nombre real del perfil se publica al reconectar. Se validan los límites IRC sin cortar los datos silenciosamente.
- Nueva ventana WHOIS: foto a la izquierda y datos a la derecha, con Estado y Biografía cuando se reciben; debajo aparece WHOIS completo. Los seis botones principales van en una fila y pasan a más filas al reducir el ancho. Se elimina la acción WHOIS dentro de esa misma ventana y la etiqueta queda como Tiempo conectado.
- Se mantiene la política de fotos de beta.29: solo cuentas autenticadas, conservación al cambiar de nick y silueta cuando no hay una foto disponible.

Incluye las funciones y correcciones de beta.29. Extraer todo el ZIP y ejecutar HexDreamsIRC.exe. Se conservan la configuración y los addons existentes.
