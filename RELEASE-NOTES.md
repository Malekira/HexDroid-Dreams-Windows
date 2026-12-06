# HexDreams IRC 0.40.0-beta.29

- Fotos vinculadas exclusivamente a la cuenta autenticada. Se conservan al cambiar de nick y desaparecen al cerrar sesión. Los usuarios sin foto muestran una silueta, también en mensajes y perfiles.
- Modos propios de sala en dos columnas, con Bajar @, Subir @ y Aplicar a la derecha, alineados con las opciones.
- Autoaway con nick opcional y recuperación del nick anterior al volver. Los comandos no desactivan la ausencia; el retorno automático se produce al enviar un mensaje.
- Corregidos /hop, /cycle y /rejoin mediante PART y JOIN, conservando la clave de sala. Revisados los argumentos de JOIN, PART, WHOIS, WHO, TOPIC, MODE, INVITE, KICK y otros comandos; /quit evita la reconexión automática.
- /idle nick consulta el tiempo de inactividad mediante WHOX, si el servidor lo anuncia. Usa el campo de idle, sin realizar WHOIS ni consultar un comando literal WHOX.
- Fondo del topic configurable por separado en Apariencia de sala. Su ancho queda limitado al área de mensajes y no cambia el título, los botones ni los usuarios.
- Notify pasa a llamarse Eventos. Reúne entradas y salidas de Notify, coincidencias de seguimiento, cambios de nick observados, posibles clones y nicks anteriores. Conserva el historial existente.
- Herramientas → Nicks de usuario permite consultar por nick, host, vhost o cuenta las observaciones guardadas localmente. Una coincidencia de host se indica como tal y no confirma que sea la misma persona.
- Botones compactos en el perfil WHOIS y opciones del addon UNO en Juegos. Se incluye en Extras el addon autónomo UNO_Completo_v3.hex, con cartas, selector de color para comodines, ventana maximizable y siguiente ronda corregida.

Extraer todo el ZIP y ejecutar HexDreamsIRC.exe. Se conservan la configuración y los addons existentes. Las consultas de nicks anteriores se basan en lo observado por esta instalación, no en un registro global del servidor.
