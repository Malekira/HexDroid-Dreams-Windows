# Control de privados v89 · Dramatiik

Para el botón de la barra se necesita HexDreams IRC 0.40.0-beta.16 o posterior.

## Actualizar conservando autoaceptados y mensajes

1. Resolver primero las solicitudes que queden pendientes. Recargar un addon reinicia su cola de sesión.
2. En Scripts → Scripts compatibles, pulsar Editar en el Control de Privados que ya está instalado.
3. Pulsar Abrir archivo… y elegir Control_Privados_mIRC_v89.mrc.
4. Guardar en la aplicación. Se conserva la misma instalación, su activación y sus archivos INI, incluidos los nicks autoaceptados y los mensajes personalizados.

No eliminar el addon anterior ni importar otra copia si se quieren conservar sus datos. Los alias duplicados no se pueden instalar juntos. Si nunca estuvo instalado, usar Importar addon .mrc/.xcr normalmente.

## Cambios

- Scripts incluye PV pendientes.
- Junto al selector Red aparece PV (n), donde n es el número de solicitudes pendientes de todas las conexiones. Pulsarlo abre la ventana.
- Cada remitente pendiente cuenta una vez por conexión; varios mensajes de la misma solicitud no aumentan el contador.
- Si no quedan pendientes, la ventana se cierra y el botón muestra PV (0). Pulsar PV (0) no abre una ventana vacía.
- Se conservan remitente, vista previa y los cinco botones: Aceptar, Ignorar, Rechazar, Autoaceptar y Configuracion.
- Los autoaceptados guardados se administran únicamente en /pvconfig, en un bloque compacto con lista, campo para nick, Agregar nick y Quitar seleccionado.
- El modo de preguntar/aceptar automáticamente, mensajes, avisos y protección del PV se conservan.

El botón de barra se declara mediante un comentario de extensión de HexDreams:
`; @hexdreams-network-button etiqueta: comando`
El menú de Scripts usa el bloque mIRC `menu menubar`. Los comentarios de extensión no se ejecutan en otros motores mIRC.
