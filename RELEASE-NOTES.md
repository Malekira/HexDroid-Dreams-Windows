# HexDreams IRC 0.40.0-beta.37

Corrección del Autoaway después de regresar:

- Cada mensaje normal reinicia el tiempo de inactividad local. Al volver, una lectura atrasada del contador del sistema ya no provoca otro away inmediato.
- Las confirmaciones de AWAY pendientes se mantienen en orden; una respuesta de regreso del ciclo anterior ya no cancela un nuevo Autoaway ni lo convierte en away manual.
- El cambio opcional de nick se repite en cada ciclo y restaura el nick normal al regresar. Las respuestas tardías ya no restauran el nick del ciclo equivocado.
- Los comandos IRC siguen sin quitar el away y el away manual sigue respetándose. Un /back explícito vuelve a preparar el temporizador.
- Se conservan las funciones de beta.36: ventana principal estrecha, selector de red inferior y fotos de la cuenta web.

Validación: pruebas de ciclos repetidos, confirmaciones tardías, inactividad del sistema desactualizada y ausencia manual; prueba nativa con tres ciclos reales sobre un servidor IRC local, con restauración de nick y comandos mientras se está ausente; suite de lógica, interfaz y ejecutable Windows empaquetado.
