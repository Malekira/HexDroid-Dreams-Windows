# HexDreams IRC 0.40.0-beta.9 · Moderación, logs y juegos

Panel de moderación con el diseño aprobado: un único editor visual de topic,
botones compactos, Aplicar a la derecha por sección y casillas alineadas.
Modos de canal según CHANMODES; +r es informativo. No se presentan cambios como
confirmados hasta recibir respuesta del servidor. Las claves/límites se validan
antes de enviar el lote.

Modos de usuario actúa sobre toda la sala: auto-voz para los miembros presentes
y nuevos, mientras conserves permisos. La voz se pierde al salir por acción del
servidor; esa fila es informativa. Mis modos guarda Auto-voz y Quitar +o al entrar
por sala/red. Se elimina la solicitud automática de OP. Los automatismos esperan
al final del inicio y NAMES; los cambios de voz se espacian y se cancelan al salir.
Los permisos y servicios siguen dependiendo de la red real.

Ventanas flotantes redimensionables. Los paneles mIRC conservan su tamaño al
actualizar controles. Notify conserva ident/host de MONITOR sin solicitar WHOIS.
El host puede ser una IP, vhost o dirección oculta; no se inventa una IP real.
En redes sin MONITOR o con su lista llena se conserva la alternativa ISON, que
no proporciona host. Avisos flotantes azul/blanco: violeta para Notify y amarillo
para notificaciones, respetando preferencias de avisos y privacidad.

Visor de logs con filtros Red, Sala, PV y Sistema y fondo azul. Los servicios
aparecen bajo Sistema. Búsqueda por selección/red sin mover ni eliminar TXT.

Nuevo menú Juegos. Ta-Te-Ti integrado, sin importar un addon: Fácil (aleatorio),
Intermedio (gana o bloquea), Difícil (estrategia óptima). Revancha conserva nivel.
Juego local sin conexión y entre dos usuarios por IRC, compatible con Anti-PV v87.
Los scripts .hex admiten @menu Juegos y el addon antiguo sigue siendo compatible.

Validación de motor, interfaz, cliente Electron con IRC local, dos jugadores y
regresiones de Anti-PV/paneles. La compilación de Windows comprueba también el
portable empaquetado. No se probó una cuenta de moderación real de Chatzona.
