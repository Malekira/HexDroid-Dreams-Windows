# Metadatos por red

En **Herramientas → Metadatos**, elegí la red que querés editar. Los datos guardados pertenecen a esa red y forman parte de su configuración y respaldo.

- **Datos del perfil**: nombre real y URL de foto de la cuenta. La opción de perfil web permite editar ubicación, sexo, edad y foto en el formato GECOS compatible, conservando los campos adicionales existentes. La foto solo se muestra para cuentas autenticadas.
- **Estado y Biografía**: campos públicos que se publican como `status` y `bio` mediante IRC METADATA. La biografía se envía en un solo párrafo.
- **IRC METADATA**: Actualizar solicita los valores del usuario propio. Editar carga una clave en el formulario; Aplicar guarda el valor para esa red y lo envía si el servidor lo admite. Quitar guarda la eliminación y la envía también. La interfaz indica cuándo llega la confirmación del servidor.

Podés preparar metadatos sin conexión. Al reconectar se publican las claves guardadas de esa red, incluidos los valores vacíos usados para quitar claves. Los cambios de nombre real se envían con SETNAME cuando está disponible; de lo contrario se aplican en el próximo registro IRC. Los límites de tamaño se validan antes de publicar.

El perfil WHOIS muestra la foto a la izquierda y los datos a la derecha. Estado y Biografía aparecen cuando la red los facilita. Debajo se puede desplegar **WHOIS completo**, seguido de los seis botones principales, que se reparten en más filas al reducir el ancho.
