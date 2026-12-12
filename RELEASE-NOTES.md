# DreamsIRC para Windows 0.40.0-beta.38

Implementación de todos los pendientes anotados:

- Nicks anteriores: los avisos automáticos se generan únicamente a partir de una entrada JOIN real de otro usuario y se muestran en la sala correspondiente. WHO, WHOIS, carga inicial de usuarios y cambios de nick siguen alimentando el historial, sin producir avisos de entradas repetidos.
- Clic derecho → Ver nicks: consulta directa del historial del usuario seleccionado, también si ya estaba conectado o la red está desconectada.
- Fotos: decodificación y reducción en un trabajador separado de IRC y de la interfaz, con una sola carga automática simultánea. Los mensajes conservan prioridad al entrar a salas y las consultas WHOIS/WHOWAS suspenden las tareas secundarias hasta finalizar o vencer su espera.
- Panel izquierdo: borde de ajuste visible también en ventanas estrechas; arrastre y teclado para cambiar el ancho de todo el panel, conservando la preferencia al reiniciar.
- Contactos reemplaza el nombre visible Notify en el panel, botones, menús, configuración y avisos. Se conservan las claves internas de configuración para mantener listas y preferencias existentes.
- Nombre del programa: DreamsIRC para Windows; ejecutable DreamsIRC.exe y ZIP DreamsIRC. Se mantienen las ubicaciones de datos e historial anteriores para cargar la configuración existente.
- Selector inferior de red: menú desplegable sobre el bloque de foto, nick y conexión, con selección por teclado y cierre al pulsar fuera; ya no abre una ventana flotante.
- Caídas de conexión: las salas y los privados conservan mensajes y borradores. Al cerrar el Status de una red desconectada se eliminan sus ventanas; las demás redes continúan abiertas.

Se conserva la corrección de Autoaway de beta.37 y el botón WHOIS de Control PV.

Validación: pruebas de JOIN frente a WHO/WHOIS, consultas manuales de nicks, caída de conexión y cierre por Status, panel ajustable, menú de redes, trabajador de imágenes y prioridad de mensajes/WHOIS con fotos lentas; suite de lógica, interfaz y ejecutable Windows empaquetado.
