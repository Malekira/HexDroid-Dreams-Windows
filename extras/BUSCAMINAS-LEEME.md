# Buscaminas · Individual y competencia

El modo individual requiere HexDreams IRC 0.40.0-beta.13 o posterior. Funciona sin conexión a IRC. El modo competencia requiere beta.11 o posterior en ambos equipos.

1. Ambos jugadores importan `Buscaminas_Competencia_v1.hex` desde Scripts → Importar archivo .hex. Se activa automáticamente.
2. Abrí Juegos → Buscaminas (o `/buscaminas`). Si ya tenías el addon importado, puede seguir apareciendo como Buscaminas · Competencia: también abre el panel actualizado.
3. Para jugar solo, elegí el nivel y pulsá Jugar solo. No necesitás red ni rival. Ganas al abrir todas las casillas seguras; pisar una mina termina la partida. Jugar otra vez crea un tablero nuevo del mismo nivel.
4. Para competir, elegí la red, el nivel y el nick del rival. Pulsá Invitar; el otro jugador debe aceptar.
5. Tras la cuenta atrás, cada uno juega su propio tablero. Ambos ven el progreso del rival sin ver las minas ocultas.

Niveles: Fácil 9×9 / 10 minas; Intermedio 16×16 / 40 minas; Difícil 30×16 / 99 minas.

Clic izquierdo abre, clic derecho marca o quita bandera. También se puede usar el botón Banderas. Flechas y Enter permiten jugar con teclado. Repetir clic sobre un número abre los vecinos si las banderas coinciden: una bandera incorrecta puede hacerte perder. El primer clic y sus casillas vecinas son seguros en cada tablero.

Gana quien despeja primero todas sus casillas seguras, o quien sobrevive cuando el rival pisa una mina. No hace falta marcar todas las minas para ganar. Una desconexión, cancelación, cambio de nick o falta de respuesta interrumpe la partida sin declarar ganador. Revancha envía una nueva invitación.

Los tableros son independientes y aleatorios. Quien invita coordina las jugadas y decide su orden de llegada; la latencia influye en finales muy ajustados. Es un juego casual, sin certificación contra trampas del anfitrión. El modo individual es completamente local, sin mensajes IRC.

El progreso viaja mediante mensajes CTCP NOTICE privados, fragmentados y espaciados para respetar el límite IRC. No se publican jugadas en la sala ni se abren privados del juego. Ambos deben usar una red que permita estos mensajes. Las partidas con privados cifrados no están disponibles. El addon requiere permisos de interfaz y envío.
