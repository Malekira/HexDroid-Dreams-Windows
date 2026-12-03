# UNO básico · By DramatiiK Dreams

Requiere HexDreams IRC **0.40.0-beta.28 o posterior**. El soporte de la mesa se incorpora en esa versión; no funciona en beta.27. No se activa ni agrega menús hasta importar el addon.

1. Extraé el programa y ejecutá HexDreamsIRC.exe.
2. En **Scripts → Importar script .hex**, elegí **Extras/UNO_Basico_v1.hex**. Se activa al importarlo.
3. Abrí **Scripts → UNO → Jugar**, o escribí `/uno`.

Podés jugar sin conexión contra una, dos o tres computadoras. Para jugar por IRC, creá una mesa en la red elegida, invitá los nicks y esperá que acepten. Se admiten entre dos y diez jugadores, todos con el addon activo en una versión compatible. Quien crea la mesa la coordina y comienza cada ronda. Cada invitado recibe su mano; de los demás solo ve nombre, cantidad de cartas y puntuación. El anfitrión coordina las manos y no hay validación externa del reparto.

Se usa el mazo clásico de 108 cartas y se reparten siete por jugador. La primera carta de acción también tiene efecto. Se juega por color, número o símbolo. Un comodín permite elegir el color. Al robar, solo se puede jugar la carta recién robada o pasar; si no coincide, el turno pasa automáticamente. Se puede optar por robar aunque se tenga una carta jugable. Al agotarse el mazo se reciclan los descartes dejando la carta superior.

Salta hace perder un turno, Reversa cambia el sentido y +2 hace robar dos y perder el turno. Con dos jugadores, Salta y Reversa vuelven a dar el turno a quien las jugó. **No se acumulan +2 ni +4**: las variantes de la casa del PDF no se aplican.

+4 es legal solo si quien lo juega no tiene una carta del color actual. La mesa permite jugarlo bajo riesgo de desafío: el siguiente jugador decide entre robar cuatro y perder su turno o desafiar. Si el +4 era ilegal, quien lo jugó roba cuatro y el desafiante conserva el turno. Si era legal, el desafiante roba seis y pierde el turno. Solo el desafiante ve las cartas de prueba. La penalización de un +2 o +4 final se aplica antes de sumar puntos.

Marcá **Decir UNO con esta carta** antes de quedar con una carta, o pulsá **¡UNO!** antes de que comience el siguiente turno. Otro jugador puede pulsar **No dijo UNO** mientras ese aviso siga pendiente; la penalización es robar dos. Las computadoras anuncian UNO y detectan omisiones al comenzar su turno.

Quien termina la mano suma las cartas restantes: números según su valor, Salta/Reversa/+2 valen 20 y comodines 50. Se juegan rondas hasta que alguien alcance 500 puntos. No se guardan partidas entre reinicios del programa.

Cerrar la ventana solo la oculta; `/uno` la vuelve a mostrar. **Terminar mesa** abandona la partida. Desactivar el addon termina sus mesas. Si alguien se desconecta o cambia de nick, se termina la mesa y hay que crear otra. Invitaciones sin respuesta vencen; las mesas IRC también vencen tras inactividad. No se juega a través de privados cifrados.

Reglas de referencia: https://service.mattel.com/instruction_sheets/uno%20basic%20is.pdf
UNO es una marca de Mattel. Addon independiente, sin imágenes ni logotipos de Mattel.
