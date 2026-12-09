# Control PV v92 · Dramatiik

Revisión WHOIS: la ventana de solicitudes incluye el botón WHOIS. Consulta al remitente seleccionado en la conexión de esa solicitud, sin aceptar el privado, enviar el saludo ni modificar sus mensajes pendientes. Al cerrar WHOIS se puede seguir revisando y aceptar, ignorar o rechazar la solicitud.

Para los submenús laterales y abrir/guardar listas TXT se necesita HexDreams IRC 0.40.0-beta.19 o posterior.

Scripts → Control PV contiene PV pendientes, Configuración, Importar autoaceptados, Exportar autoaceptados y Ayuda. El submenú es una función general del programa, disponible para cualquier addon que declare una jerarquía.

Importar: Abrir TXT… permite elegir un archivo; también se puede pegar texto. Un nick por línea, hasta 50 por operación. Revisar el contenido y pulsar Importar. Valida todas las líneas antes de guardar y combina la lista sin duplicados ni borrar los nicks guardados.

Exportar: Guardar TXT… guarda la lista completa donde elijas. También se puede seleccionar/copiar el texto. Cancelar los selectores no modifica las listas ni archivos.

El botón PV(n), la vista previa, los seis botones de pendientes y el cierre automático se conservan. En Configuración: listado a la izquierda; campo de nick, Agregar y Quitar apilados a la derecha.

Para actualizar conservando datos, resolver primero los privados pendientes. En la ventana Scripts → Scripts compatibles → Editar la instalación existente → Abrir archivo… → Control_Privados_mIRC_v92.mrc → Guardar en la aplicación. No eliminar el addon ni importar una segunda copia: comparten alias. Se conservan los INI de mensajes y autoaceptados.

El indicador de control `hexdreams-file` habilita intercambio TXT en campos multilinea del motor compatible. Otros addons pueden usarlo; no ejecuta el contenido del archivo como código. El selector de TXT es independiente de la carpeta recordada para archivos de scripts.
