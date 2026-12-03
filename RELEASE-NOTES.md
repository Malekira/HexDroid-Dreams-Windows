# HexDreams IRC 0.40.0-beta.26 · Host de Notify

Se refuerza la recuperación del host/vhost de Notify: cuando USERHOST responde vacío, no está disponible o agota su espera, se consulta WHO/WHOX para ese nick. Estas consultas no bloquean el chat ni se muestran como respuestas manuales en Status. Notify no emite WHOIS automáticos.

Se reutilizan los hosts confirmados que llegan por mensajes, WHO, WHOX y consultas WHOIS manuales. Si un aviso había quedado como host no disponible, su registro de Notify y el del indicador de advertencia se actualizan al obtener el host, sin crear otra notificación ni cambiar el contador de no leídos. La actualización queda limitada a la misma red y a la misma presencia del usuario, para no atribuir un host a otra persona que reutilice el nick.

El host permanece en los avisos y registros; no se agrega al listado lateral. Se conserva el último host confirmado para avisar las salidas. No hace falta cambiar listas de Notify ni reimportar addons.

Incluye los cambios de beta.25. Portable Windows x64: extraer todo el ZIP y ejecutar HexDreamsIRC.exe. Se conservan configuración, historiales y addons existentes.
