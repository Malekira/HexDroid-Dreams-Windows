# HexDreams IRC 0.40.0-beta.36

Implementación de todos los pendientes anotados desde beta.35:

- Ventana principal: ancho mínimo reducido de 760 a 420 píxeles; menús y herramientas se distribuyen en varias filas, el chat conserva espacio para escribir y la lista de usuarios puede abrirse sobre el chat en ventanas estrechas. La anchura elegida se conserva al reiniciar.
- Cambio de red: pulsar el bloque inferior izquierdo (foto, nick y conexión) abre el selector de redes. También funciona con Enter/Espacio y conserva el último chat y el borrador de cada red.
- Metadatos → Perfil: «Conectar cuenta web», «Actualizar foto», «Cambiar foto…» y «Desvincular». La autenticación se abre en una ventana aislada del servicio oficial y se comprueba que sea la misma cuenta registrada de la red, aunque el nick visible sea otro.
- Fotos: selección de archivo, vista previa, recorte cuadrado con zoom/posición y subida al servicio oficial. Se guarda y publica la URL real devuelta por el perfil, incluidas las rutas nuevas con carpeta e identificador, en lugar de construir siempre nick.png.
- La URL actual se recupera al vincular la cuenta, al abrir Metadatos y al identificar la cuenta IRC en conexiones posteriores. La consulta automática espera detrás de los mensajes y de la entrada en sala.
- Sesiones web por red: credenciales fuera de la configuración exportable y del renderer; almacenamiento cifrado si el sistema lo permite, o solo durante la sesión actual. La sesión vencida permite volver a conectar la cuenta. Las restricciones de acceso web con proxy siguen vigentes.

Para recuperar automáticamente la foto actual o subir una nueva: Herramientas → Metadatos → Perfil → Conectar cuenta web (una vez por red).

Validación: pruebas de autenticación/callback, cuenta distinta, sesión vencida, aislamiento por red, URL con identificador, recorte y subida; prueba nativa con servidor IRC local y servicio HTTP simulado, ventanas estrechas, cambio de red con borradores, suite de interfaz y ejecutable Windows empaquetado.
