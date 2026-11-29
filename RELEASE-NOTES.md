# HexDreams IRC 0.40.0-beta.18 · Notify, primer mensaje y ventana de Scripts

Notify interpreta las respuestas MONITOR con nick!ident@host y datos adicionales de cuenta, como el cliente Android. Negocia draft/extended-monitor o extended-monitor cuando el servidor los anuncia.

Una consulta USERHOST vencida ya no desactiva toda la recuperación de hosts hasta reconectar: reintenta de forma limitada con espera y permite consultar los demás nicks. Se conserva la limitación de un nick por consulta y no se usa WHOIS. Cuando no se obtiene el dato, se muestra «Host no disponible», sin atribuir necesariamente la causa al servidor. Los hosts permanecen fuera de la barra lateral.

Las consultas automáticas de WHO, avatares y Notify se espacian y esperan la secuencia de inicio. Los mensajes escritos se envían directamente y dan margen antes de continuar las consultas. Se mantienen primero la conexión y los comandos personalizados de login, seguidos de la entrada a salas; no es necesario retrasar la entrada hasta completar Notify. La confirmación de entrega continúa dependiendo del servidor.

La tabla de Scripts compatibles vuelve a tener cinco columnas alineadas, con el mismo formato que los scripts .hex.

Se conservan los historiales, configuraciones, addon Control Privados v89 y juegos.

Portable para Windows: extraer el ZIP y ejecutar HexDreamsIRC.exe. No necesita instalación.
