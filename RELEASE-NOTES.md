# HexDreams IRC 0.40.0-beta.17 · Comandos y host de Notify

La ventana WHOIS / WHO ahora se llama Comandos. Reúne las respuestas de consultas manuales al servidor, como WHO, WHOIS, WHOWAS, TIME, VERSION, USERHOST y otras, incluidos sus errores. Los mensajes de Nick, Chan y Memo conservan su destino separado. Se mantienen los historiales existentes.

Notify recupera el host/vhost mediante USERHOST cuando MONITOR o ISON no lo entregan, reutilizando también los datos actuales recibidos del servidor. Las consultas se limitan a un nick por segundo, después de la secuencia de inicio, sin WHOIS ni bloqueo del chat. Los eventos de entrada, salida y cambio de nick incluyen el host conocido; la barra lateral conserva solo nick y red.

Si el servidor no facilita el host o el usuario ya salió antes de obtenerlo, se indica expresamente. No es posible descubrir una IP real que el servidor oculta ni completar retroactivamente eventos antiguos sin datos.

Se mantienen el addon Control Privados v89 y los juegos de la versión anterior.

Portable para Windows: extraer el ZIP y ejecutar HexDreamsIRC.exe. No necesita instalación.
