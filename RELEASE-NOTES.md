# HexDreams IRC 0.40.0-beta.14 · Host visible en Notify

Notify muestra ident@host bajo el nick en la lista lateral. El registro de entradas, salidas y cambios de nick y las notificaciones de Windows incluyen también el host facilitado por el servidor. Los avisos flotantes conservan esa información.

La lista actualiza el host aunque el nick ya figurase en línea, y sigue los cambios de nick y CHGHOST. Se usan datos recibidos por MONITOR y eventos IRC, sin agregar consultas WHOIS. No se confunde el host del usuario con el servidor de la red. Si el servidor no facilita host, no se inventa ni se intenta revelar una IP oculta.

Se mantienen Buscaminas individual y competencia, Ta-Te-Ti y los avisos del sistema configurables.

Portable Windows: extraer el ZIP y ejecutar HexDreamsIRC.exe. No necesita instalación.
