# Cambios aprobados e implementados · 28 de noviembre de 2026

Autorización: después de aprobar las vistas previas, el usuario pidió implementar
los cambios e integrar Ta-Te-Ti con Fácil, Intermedio y Difícil.

- Panel de moderación: editor único de topic, herramientas mínimas, Aplicar por
  sección, casillas y descripciones alineadas, modos de servidor de solo lectura.
- Modos de usuario afecta a toda la sala; no hay selector de nick. Auto-voz local
  para usuarios presentes/nuevos con permisos vigentes y cola espaciada. La voz
  se pierde al salir por el propio IRC: fila informativa, sin automatismo ficticio.
- Mis modos: auto-voz y quitar +o al entrar. No solicitar OP automáticamente.
- Visor de logs: diseño aprobado con cuatro filtros y lector azul; reutiliza TXT.
- Ventanas flotantes redimensionables; paneles compatibles conservan el tamaño.
- MONITOR conserva ident/host sin WHOIS. No puede revelar una IP ocultada por la
  red; ISON permanece como alternativa cuando MONITOR no existe o está lleno.
- Avisos azul/blanco con borde violeta para Notify y amarillo para notificaciones.
- Menú Juegos con Ta-Te-Ti integrado y tres niveles. Juego por IRC sin cambiar el
  protocolo anterior; se conserva compatibilidad con el addon y Anti-PV v87.

El análisis verificó que NAMES/MODE se solicitaban por cada eco de voz. Los cambios
formados solo por prefijos anunciados (por ejemplo +vv Alice Bob) se aplican desde
el eco autoritativo a la lista local. Otros cambios conservan la consulta completa.
Esto evita multiplicar respuestas de NAMES durante auto-voz de una sala entera.

Pruebas: motor/almacenamiento, Chromium, Electron + IRC local, dos jugadores y
regresiones de privados/paneles. Sin validación con una cuenta real de moderador.
