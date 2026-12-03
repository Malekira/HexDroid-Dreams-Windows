# UNO autónomo v3 · By DramatiiK Dreams

**UNO_Completo_v3.hex contiene el juego completo en lenguaje .hex**: mazo de 108 cartas, reparto, turnos, reglas, computadora, puntuación y ventana con cartas de colores. No llama a `game.uno` ni depende del motor UNO que se incluyó dentro de la aplicación.

Requiere HexDreams IRC **beta.28 o posterior**, por su soporte general de formularios y submenús .hex. No requiere instalar otra versión del programa si ya tenés beta.28.

## Instalar

1. Si importaste una versión anterior de UNO, desactivala o quitala para evitar dos opciones UNO.
2. Abrí **Scripts → Importar script .hex** y elegí `UNO_Completo_v3.hex`.
3. Abrí **Juegos → UNO → Jugar** o escribí `/uno2`.

El ZIP contiene este archivo de instrucciones y el addon. Extraelo antes de importar el `.hex`.

## Cambios de la versión 3

- Cartas verticales de proporción fija, con solo el número o símbolo sobre el color.
- Controles pequeños y discretos.
- Botón **Maximizar / Restaurar** para ampliar la ventana sin deformar las cartas.
- Al jugar un comodín aparece una ventana para elegir el color; cancelar conserva la carta en la mano. También se pregunta el color si la carta inicial es un comodín.
- Corregido **Siguiente ronda**: reparte una mano nueva y conserva la puntuación.

## Modalidades locales

- **Contra computadora:** elegí entre dos y cuatro jugadores totales; vos jugás contra una, dos o tres computadoras. Funciona sin conexión ni redes guardadas.
- **Personas en este equipo:** entre dos y diez jugadores. Se pasan el equipo por turnos; la mano queda oculta hasta que el siguiente jugador pulse **Mostrar mis cartas**.

Esta versión autónoma **no incluye partidas por IRC**. Las invitaciones por IRC de la primera versión usaban el motor integrado en la aplicación.

## Reglas

Siete cartas por jugador. Se juega por color, número o símbolo. Si robás una carta, solo podés jugar la recién robada o pasar; si no coincide, pasa el turno automáticamente. El mazo de descartes se recicla dejando la carta superior.

Salta hace perder un turno. Reversa cambia el sentido y, con dos jugadores, permite volver a jugar a quien la descartó. +2 hace robar dos y perder el turno. Al jugar un comodín se abre el selector de color. Se aplican también las cartas de acción iniciales; un +4 inicial vuelve al mazo.

+4 es legal únicamente si no tenés el color actual. Se permite jugarlo bajo riesgo de desafío: si fue ilegal, quien lo jugó roba cuatro y el desafiante conserva su turno. Si fue legal, el desafiante roba seis y pierde su turno. Las cartas de prueba solo se muestran al desafiante; en el modo compartido hay una confirmación para pasarlas al siguiente jugador. **No se acumulan +2 ni +4**.

Marcá **Decir UNO con esta carta** antes de quedar con una, o pulsá **¡UNO!** antes de que comience la siguiente acción. Otro jugador puede reclamar **No dijo UNO** y hacer robar dos. La computadora anuncia UNO y reclama las omisiones.

Quien gana la ronda suma los números restantes según su valor, las acciones por 20 y los comodines por 50. Gana la partida quien llega a **500 puntos**. Las penalizaciones de la carta final se cobran antes de puntuar.

Cerrar la ventana solo la oculta: `/uno2` la recupera. **Terminar mesa** abandona la partida. No se guardan partidas tras reiniciar el programa.

Referencia: https://service.mattel.com/instruction_sheets/uno%20basic%20is.pdf
UNO es una marca de Mattel. Addon independiente sin imágenes ni logotipos oficiales.
