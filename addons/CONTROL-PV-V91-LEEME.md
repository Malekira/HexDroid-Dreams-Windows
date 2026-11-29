# Control PV v91 · Dramatiik

Añade Importar autoaceptados y Exportar autoaceptados al grupo Control PV de Scripts.

## Intercambio por texto

Importar abre un cuadro donde pegar hasta 50 nicks por operación, uno por línea. Se valida todo antes de guardar: una línea inválida cancela la operación. Combina los nicks con los existentes, sin duplicarlos ni borrar datos. Para listas mayores se pueden importar varios bloques.

Exportar muestra la lista guardada completa, un nick por línea, en un cuadro de solo lectura. Hacer clic en el texto, Ctrl+A y Ctrl+C para copiarla y pegarla en un TXT o en el cuadro de importación de otra instalación. No incluye contraseñas ni mensajes personalizados.

El motor actual no ofrece al addon un selector de archivos externos; esta versión intercambia texto por copiar y pegar. El selector directo de TXT requiere un cambio posterior en la aplicación.

Se mantienen el contador PV(n), las acciones y vista previa de pendientes, su cierre al quedar vacío y la disposición de autoaceptados de v90.

En beta.18 los menús se muestran como rutas «Control PV › …». La jerarquía está preparada para el futuro submenú lateral.

## Actualizar conservando datos

Resolver primero las solicitudes pendientes. En Scripts → Scripts compatibles, Editar la instalación existente → Abrir archivo… → Control_Privados_mIRC_v91.mrc → Guardar en la aplicación. Se conservan los INI con autoaceptados y mensajes. No eliminar la instalación anterior ni importar una segunda copia con los mismos alias.

Solo es un addon: no incluye ni modifica el ejecutable de HexDreams.
