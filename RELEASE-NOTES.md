# HexDreams IRC 0.40.0-beta.10 · Panel compacto y F11

El topic reutiliza el selector de colores IRC de Nick completion. Ambas paletas
usan el mismo componente compacto, horizontal y ajustado a los colores.

Panel de moderación: Topic, Modos de canal, Modos de usuario y Mis modos son
secciones desplegables. Plegarlas conserva los borradores y las preferencias.
Modos de canal tiene filas compactas y solo muestra modos editables; los modos
del servidor siguen protegidos y se omiten del panel. Botones Aplicar por sección.
Las X de las ventanas flotantes quedan centradas y alineadas a la derecha.

F11 entra y sale de pantalla completa nativa. En modo normal la barra de menús
solo muestra el logo: HexDreams IRC permanece en la barra de título de Windows.
En pantalla completa el nombre aparece junto al logo de la barra de menús.

Los avisos flotantes de menciones, NOTICE y Notify aparecen centrados abajo,
con el formato compacto del aviso de Status, fondo azul y letras blancas.
Borde amarillo para menciones/NOTICE y violeta para Notify. Desaparecen solos,
no quitan el foco y son independientes de las notificaciones de Windows.

Se mantienen Ta-Te-Ti, sus tres niveles, los paneles compatibles, Anti-PV y el
visor de logs de beta.9. Validación: motor, interfaz y cliente Electron. F11 nativo
se comprueba en Windows porque Linux headless no tiene gestor de ventanas.
La compilación vuelve a comprobar el portable Windows antes de publicarlo.
