# HexDreams IRC 0.40.0-beta.28 · Addon UNO básico

Nuevo addon importable **Extras/UNO_Basico_v1.hex**. Se abre con `/uno` o en Scripts → UNO → Jugar. Se incluye la ayuda en el mismo submenú y en Extras/UNO-LEEME.md. El juego solo se habilita al importar y activar el addon; requiere beta.28 o posterior.

- UNO clásico de 108 cartas, siete por jugador, colores, números, Salta, Reversa, +2, Comodín y +4. Se aplican las cartas iniciales y se recicla el mazo de descartes.
- Partidas locales sin conexión contra 1-3 computadoras o mesas IRC de 2-10 jugadores con invitación y aceptación. Todos los participantes deben tener el addon activo. El creador de la mesa coordina la partida.
- Aviso de UNO y penalización por omitirlo; desafíos al +4 con prueba visible solo para quien desafía. No se acumulan penalizaciones como regla de la casa.
- Rondas y puntuación clásica hasta 500 puntos, incluyendo las penalizaciones de la última carta.
- Ventana compacta, cartas con nombre del color, controles por teclado y adaptación a paneles estrechos. Cerrar solo oculta la ventana; Terminar mesa abandona la partida.
- Mensajes del protocolo privados y fragmentados dentro del tamaño de IRC, sin abrir privados ni pasar por el control de PV. Cada invitado recibe su mano, no las de los demás, salvo la prueba de un desafío al +4. La mesa finaliza si un jugador abandona, cambia de nick o se desconecta.
- Los submenús declarados con `@menu Scripts | Nombre > Opción | alias` están disponibles para cualquier addon .hex. Se corrige abrir opciones de scripts sin una red activa.

Incluye las correcciones de historial, restauración e interfaz de beta.27. Extraer todo el ZIP y ejecutar HexDreamsIRC.exe. Se mantienen la configuración y los addons existentes.
