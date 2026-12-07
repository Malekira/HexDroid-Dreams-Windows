# HexDreams IRC 0.40.0-beta.33

- El envío de mensajes tiene prioridad sobre Notify y la carga automática de fotos al entrar a una sala. La prioridad se renueva también al entrar en otras salas después del login.
- Las consultas automáticas esperan mientras escribís o se procesa un envío, incluidos los filtros de scripts y el cifrado. Se conservan esos controles; la prioridad se libera también si el mensaje se rechaza o falla.
- Las fotos automáticas se aplazan durante ese intervalo y se reintentan después. Una descarga lenta no bloquea el envío de mensajes y una respuesta de foto que llega durante un envío cede antes de decodificarse. Las imágenes en caché siguen disponibles.
- La cola automática también cede si el socket tiene datos pendientes. Notify y las fotos vuelven a trabajar cuando termina la actividad de entrada, sin esperar indefinidamente al resto de consultas automáticas.

Incluye las correcciones anteriores. Extraer todo el ZIP y ejecutar HexDreamsIRC.exe. Se conservan la configuración y los addons existentes.
