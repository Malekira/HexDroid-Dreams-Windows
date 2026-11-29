# Control de privados v90 · Dramatiik

Addon .mrc para HexDreams IRC. No incluye ni sustituye el programa portable.

## Cambios

- Define el grupo Control PV en el menú Scripts, con PV pendientes, Configuración y Ayuda.
- Conserva el botón PV (n), el contador, la vista previa y los cinco botones de pendientes.
- En Configuración: listado de autoaceptados a la izquierda; a la derecha el campo de nick, debajo Agregar nick y debajo Quitar seleccionado.
- Mantiene los mismos archivos INI y el comportamiento de protección de privados.

## Presentación en HexDreams IRC beta.18

El motor actual presenta los grupos como rutas de botones dentro de Scripts: «Control PV › PV pendientes», «Control PV › Configuración» y «Control PV › Ayuda». Las tres acciones funcionan. Convertir Control PV en un submenú desplegable visual requiere una modificación posterior del programa; este archivo ya declara la jerarquía necesaria.

## Actualizar sin perder datos

1. Resolver primero las solicitudes pendientes: recargar un addon reinicia su cola de sesión.
2. En la ventana Scripts, apartado Scripts compatibles, pulsar Editar en la instalación existente de Control de Privados.
3. Abrir archivo… → Control_Privados_mIRC_v90.mrc → Guardar en la aplicación.

Así se conserva la instalación y sus INI, incluidos autoaceptados y mensajes. No eliminar el addon anterior ni importar una segunda copia: comparten alias y no deben ejecutarse juntos.

Si nunca se instaló Control de Privados, importar este .mrc normalmente. Para el botón de barra se necesita HexDreams IRC beta.16 o posterior.
