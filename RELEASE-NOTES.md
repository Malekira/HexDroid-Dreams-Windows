# HexDreams IRC 0.40.0-beta.32

Se implementan únicamente los pendientes autorizados:

- Status filtra los listados automáticos de salas, las listas de nicks/WHO/WHOX internas, los perfiles SETNAME codificados y las fechas técnicas de creación de sala/topic. Mantiene los avisos importantes, los errores y las respuestas a consultas manuales. El filtrado también se aplica al recuperar Status; los datos necesarios para salas y perfiles siguen procesándose internamente.
- La foto de WHOIS conserva un marco cuadrado y recorte circular al cambiar el ancho. El nick usa una presentación más compacta para evitar cortes innecesarios. Se retira Ver / quitar bans de WHOIS.
- El perfil lateral muestra Dar ban cuando tenés @ o permisos superiores en la sala compartida. Abre opciones por nick, host/vhost, ident+host o máscara personalizada, con expulsión y motivo opcionales. Usa los datos ya recibidos, sin exigir WHOIS. Los permisos y la presencia del usuario se comprueban otra vez al aplicar.
- Nicks de usuario abre una ventana compacta con los nicks encontrados y sin fechas visibles. Ver más despliega los detalles nick por nick, con fechas, hosts y coincidencias. Las fechas siguen almacenadas.
- El topic tiene un máximo de 600 bytes, incluidos los códigos de formato. El editor muestra el límite efectivo si el servidor admite menos. Se respetan TOPICLEN, la codificación y el tamaño de línea IRC; 600 bytes completos se pueden enviar cuando la red anuncia capacidad suficiente mediante LINELEN. No se recorta el texto silenciosamente.

Incluye las correcciones anteriores. Extraer todo el ZIP y ejecutar HexDreamsIRC.exe. Se conservan la configuración y los addons existentes.
