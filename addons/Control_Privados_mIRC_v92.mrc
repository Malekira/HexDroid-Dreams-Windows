; Control de privados v92 - HexDreams IRC beta.16 o posterior para el boton de barra.
; @hexdreams-network-button $+(PV,$chr(32),$chr(40),$pv.total,$chr(41)): pvpendientes
;IRcap8 bf755fb6036472365a770057f941b135
; ========================================================================
; CONTROL DE PRIVADOS - vista previa y acciones (version 92)
; ========================================================================
; Creado por Dramatiik
; /pvconfig       Configurar mensajes, modo y avisos
; /pvpendientes   Ver solicitudes y aceptar/rechazar/ignorar
; /si [nick]      Aceptar un privado pendiente en la conexion activa
; /no [nick]      Rechazar un privado y enviar el mensaje de rechazo
; /pvignorar nick  Descartar la solicitud sin responder ni bloquear
; /pvreset nick   Permitir que ese nick vuelva a solicitar un privado
; /pvautoagregar nick  Agregar nick a autoaceptados persistentes
; /pvautoquitar nick   Quitar nick de autoaceptados persistentes
;
; {nick} se sustituye por el nick real en los tres mensajes.
; Se conservan el saludo y las opciones de versiones anteriores.
; Aceptaciones y rechazos manuales duran la sesion. La lista autoaceptada
; se guarda en pv_saludo.ini para conservarla al cerrar mIRC.
; ------------------------------------------------------------------------
; CREDITOS: este texto aparece al instalar/cargar el addon.
; Cada palabra usa un color mIRC distinto; $chr(15) restaura el estilo.
; El credito aparece en Status y no se envia a ninguna sala o privado.
; ------------------------------------------------------------------------

alias pv.creditos {
  echo -s $+($chr(3),04,Gracias,$chr(3),07,$chr(32),por,$chr(3),02,$chr(32),usar,$chr(3),03,$chr(32),nuestro,$chr(3),12,$chr(32),Addon,$chr(3),06,$chr(32),-,$chr(3),10,$chr(32),by,$chr(3),13,$chr(32),Dramatiik,$chr(15))
}

on *:LOAD: {
  pv.creditos
}

alias pv.ruta {
  return $+($scriptdir,pv_saludo.ini)
}

alias pv.clave {
  return $+($cid,.,$lower($1))
}

alias pv.mensaje {
  ; Recupera los mensajes de configuracion. Si falta uno usa el predeterminado.
  var %tipo = $lower($1)
  if (%tipo == espera) {
    var %valor = $readini($pv.ruta,n,Mensajes,espera)
    if ($len(%valor) == 0) return Espere por favor, estoy revisando su solicitud de privado...
    return %valor
  }
  if (%tipo == aceptacion) {
    var %valor = $readini($pv.ruta,n,Mensajes,aceptacion)
    ; Compatibilidad con versiones antiguas del addon.
    if ($len(%valor) == 0) var %valor = $readini($pv.ruta,n,Saludo,texto)
    if ($len(%valor) == 0) return Hola {nick}, ¿En Qué Te Puedo Ayudar? =)
    return %valor
  }
  if (%tipo == rechazo) {
    var %valor = $readini($pv.ruta,n,Mensajes,rechazo)
    if ($len(%valor) == 0) return Disculpa {nick}, no puedo aceptar tu privado en este momento.
    return %valor
  }
}

alias pv.personalizar {
  ; $1 = espera / aceptacion / rechazo, $2 = nick.
  var %marca = $+($chr(123),nick,$chr(125))
  return $replace($pv.mensaje($1),%marca,$2)
}

alias pv.modo {
  if ($readini($pv.ruta,n,Opciones,modo) == auto) return auto
  return preguntar
}

alias pv.usarventana {
  if ($readini($pv.ruta,n,Opciones,ventana) == 0) return 0
  return 1
}

alias pv.usartip {
  if ($readini($pv.ruta,n,Opciones,tip) == 0) return 0
  return 1
}

; ========================================================================
; LISTA PERSISTENTE DE NICKS AUTOACEPTADOS
; Se guarda en la seccion [Autoaceptados] de pv_saludo.ini.
; Es una lista global para las conexiones del mismo mIRC (solo nick).
; ========================================================================

alias pv.esauto {
  if (!$1) return 0
  if ($readini($pv.ruta,n,Autoaceptados,$lower($1)) == 1) return 1
  return 0
}

alias pv.nickvalido {
  ; Sin espacios, caracteres de control ni separadores de INI.
  ; Admite nicks con barras verticales, guiones y corchetes.
  if (!$1) return 0
  if ($0 != 1) return 0
  if ($len($1) > 32) return 0
  if ($regex($1,/^[^\s=;:]+$/) == 0) return 0
  return 1
}

alias pv.auto.pendiente {
  ; Ejecutado en cada conexion por /scon -a.
  var %clave = $pv.clave($1)
  if ($hget(PV_Rechazados,%clave)) hdel PV_Rechazados %clave
  if ($hget(PV_Pendientes,%clave)) {
    pv.aceptar $hget(PV_Pendientes,%clave)
  }
}

alias pvautoagregar {
  if (!$pv.nickvalido($1-)) {
    echo 4 -s [PV] Escribi un solo nick valido, de hasta 32 caracteres. Uso: /pvautoagregar Nick
    return
  }
  var %nick = $lower($1)
  if ($pv.esauto(%nick)) {
    echo 3 -s [PV] %nick ya esta en la lista de autoaceptados.
    pv.auto.refrescar
    return
  }
  writeini $qt($pv.ruta) Autoaceptados %nick 1
  if (!$pv.esauto(%nick)) {
    echo 4 -s [PV] No se pudo guardar el nick. Revisa la carpeta del script.
    return
  }
  ; Si habia una solicitud de ese nick en cualquier conexion, aceptarla ahora.
  scon -a pv.auto.pendiente %nick
  echo 3 -s [PV] %nick agregado a autoaceptados. Queda guardado para futuras sesiones.
  pv.auto.refrescar
}

alias pvautoquitar {
  if (!$pv.nickvalido($1-)) {
    echo 4 -s [PV] Uso: /pvautoquitar Nick
    return
  }
  var %nick = $lower($1)
  if (!$pv.esauto(%nick)) {
    echo -s [PV] %nick no figura en la lista de autoaceptados.
    return
  }
  remini $qt($pv.ruta) Autoaceptados %nick
  if ($pv.esauto(%nick)) {
    echo 4 -s [PV] No se pudo quitar el nick de la lista.
    return
  }
  ; Los PV aceptados manual o automaticamente antes de quitarlo siguen
  ; aceptados ESTA sesion. Para revocar ahora: /pvreset Nick.
  echo 3 -s [PV] %nick quitado de autoaceptados. Si ya estaba aceptado esta sesion, usa /pvreset %nick para revocarlo.
  pv.auto.refrescar
}

; Una solicitud nueva se notifica una sola vez al usuario.
alias pv.aviso {
  var %nick = $1
  var %clave = $pv.clave(%nick)
  if ($hget(PV_Pendientes,%clave)) return
  hadd -m100 PV_Pendientes %clave %nick
  hadd -m100 PV_Horas %clave $time(HH:nn)
  set %pv_ultimo %nick
  msg %nick $pv.personalizar(espera,%nick)
  echo 3 -s [PV pendiente] %nick escribio desde la conexion $cid $+ . Usa /si %nick o /no %nick $+ .
  if ($pv.usartip) {
    ; Esta es una notificacion mIRC Tips cerca del area de notificaciones de Windows.
    noop $tip($+(pv_,%clave),Solicitud de privado,%nick te ha escrito. Abri /pvpendientes para decidir.,15)
  }
  if ($pv.usarventana) pv.mostrar
  else pv.refrescar
}

; Cada solicitud guarda hasta 25 mensajes, incluyendo el inicial.
alias pv.guardar {
  if ($len($2-) == 0) return
  var %clave = $1
  var %n = $hget(PV_Cantidad,%clave)
  if (%n >= 25) return
  hinc -m100 PV_Cantidad %clave
  var %item = $+(%clave,.,$hget(PV_Cantidad,%clave))
  hadd -m100 PV_Mensajes %item $time(HH:nn:ss) $2-
  if ($dialog(pv_pendientes)) pv.refrescar
}

alias pv.borrarbuf {
  var %clave = $1
  var %n = $hget(PV_Cantidad,%clave)
  var %i = 1
  while (%i <= %n) {
    hdel PV_Mensajes $+(%clave,.,%i)
    inc %i
  }
  if (%n) hdel PV_Cantidad %clave
}

; Regresa el ultimo nick pendiente de la conexion activa, si no hay argumento.
alias pv.elegir {
  if ($1) return $1
  var %clave = $pv.clave(%pv_ultimo)
  if ($hget(PV_Pendientes,%clave)) return $hget(PV_Pendientes,%clave)
  var %item = $hfind(PV_Pendientes,$+($cid,.*),1,w)
  if (%item) return $hget(PV_Pendientes,%item)
}

; Acepta en el contexto de la conexion especificada (scid desde el dialogo).
alias pv.aceptar {
  var %nick = $1
  if (!%nick) {
    echo -s [PV] No hay nick seleccionado.
    return
  }
  var %clave = $pv.clave(%nick)
  if (!$hget(PV_Pendientes,%clave)) {
    echo -s [PV] No hay solicitud pendiente de %nick en esta conexion.
    pv.refrescar
    return
  }
  hadd -m100 PV_Aceptados %clave 1
  hdel PV_Pendientes %clave
  hdel PV_Horas %clave
  query %nick
  var %n = $hget(PV_Cantidad,%clave)
  if (%n) {
    echo %nick --- Mensajes recibidos antes de aceptar el privado ---
    var %i = 1
    while (%i <= %n) {
      var %registro = $hget(PV_Mensajes,$+(%clave,.,%i))
      echo %nick $+([,$gettok(%registro,1,32),]) $+(<,%nick,>) $gettok(%registro,2-,32)
      inc %i
    }
    echo %nick --- Fin de los mensajes pendientes ---
  }
  pv.borrarbuf %clave
  msg %nick $pv.personalizar(aceptacion,%nick)
  echo 3 -s [PV aceptado] %nick fue aceptado y se envio el saludo.
  pv.refrescar
}

; Rechazar: manda respuesta y deja el nick bloqueado en esta sesion.
; Ignorar: solo descarta la solicitud actual; no responde NI bloquea.
; Si el usuario vuelve a escribir, se genera una solicitud nueva.
alias pv.denegar {
  var %nick = $1
  var %accion = $2
  if (!%nick) {
    echo -s [PV] No hay nick seleccionado.
    return
  }
  var %clave = $pv.clave(%nick)
  if (!$hget(PV_Pendientes,%clave)) {
    echo -s [PV] No hay solicitud pendiente de %nick en esta conexion.
    pv.refrescar
    return
  }
  ; Se elimina solamente la solicitud y sus mensajes pendientes.
  hdel PV_Pendientes %clave
  hdel PV_Horas %clave
  pv.borrarbuf %clave
  if (%accion == rechazo) {
    hadd -m100 PV_Rechazados %clave 1
    if ($query(%nick)) close -m %nick
    msg %nick $pv.personalizar(rechazo,%nick)
    echo 4 -s [PV rechazado] Se envio el rechazo a %nick $+ .
    echo -s [PV] Para recibir nuevas solicitudes de este nick: /pvreset %nick
  }
  else {
    ; IGNORAR: ni /ignore, ni tabla de rechazados, ni cierre del PV.
    ; El siguiente mensaje del nick vuelve a generar una solicitud.
    echo 3 -s [PV ignorado] Se descarto la solicitud de %nick sin responder ni bloquearlo. Puede volver a escribir.
  }
  pv.refrescar
}

alias pv.rechazar {
  pv.denegar $1 rechazo
}

alias pv.ignorar {
  pv.denegar $1 ignorar
}

alias si {
  var %nick = $pv.elegir($1)
  if (!%nick) {
    echo -s [PV] No hay solicitudes pendientes en esta conexion.
    return
  }
  pv.aceptar %nick
}

alias no {
  var %nick = $pv.elegir($1)
  if (!%nick) {
    echo -s [PV] No hay solicitudes pendientes en esta conexion.
    return
  }
  pv.rechazar %nick
}

alias pvignorar {
  var %nick = $pv.elegir($1)
  if (!%nick) {
    echo -s [PV] No hay solicitudes pendientes en esta conexion.
    return
  }
  pv.ignorar %nick
}

alias pvreset {
  if (!$1) {
    echo -s [PV] Uso: /pvreset nick
    return
  }
  var %clave = $pv.clave($1)
  if ($hget(PV_Aceptados,%clave)) hdel PV_Aceptados %clave
  if ($hget(PV_Rechazados,%clave)) hdel PV_Rechazados %clave
  if ($hget(PV_Pendientes,%clave)) hdel PV_Pendientes %clave
  if ($hget(PV_Horas,%clave)) hdel PV_Horas %clave
  pv.borrarbuf %clave
  echo -s [PV] Permiso reiniciado para $1 en esta conexion.
  pv.refrescar
}

alias pv.auto {
  var %nick = $1
  var %clave = $pv.clave(%nick)
  if ($hget(PV_Aceptados,%clave)) return
  hadd -m100 PV_Aceptados %clave 1
  echo 3 -s [PV automatico] Se acepto a %nick (conexion $cid $+ ).
  msg %nick $pv.personalizar(aceptacion,%nick)
}

; Primera linea de un privado que no tiene ventana de query.
; Importante: halt en on ^OPEN evita el on TEXT inicial. Por eso
; guardamos el mensaje inicial aqui antes de bloquear la ventana.
on ^*:OPEN:?:*: {
  if (!$nick) return
  var %clave = $pv.clave($nick)
  if ($pv.esauto($nick)) {
    if ($hget(PV_Rechazados,%clave)) hdel PV_Rechazados %clave
    if ($hget(PV_Pendientes,%clave)) pv.aceptar $nick
    else pv.auto $nick
    return
  }
  if ($hget(PV_Rechazados,%clave)) halt
  if ($hget(PV_Aceptados,%clave)) return
  if ($hget(PV_Pendientes,%clave)) {
    pv.guardar %clave $1-
    halt
  }
  if ($pv.modo == auto) {
    pv.auto $nick
    return
  }
  pv.aviso $nick
  pv.guardar %clave $1-
  halt
}

; Mensajes entrantes de una query ya abierta.
on ^*:TEXT:*:?: {
  var %clave = $pv.clave($nick)
  if ($pv.esauto($nick)) {
    if ($hget(PV_Rechazados,%clave)) hdel PV_Rechazados %clave
    if ($hget(PV_Pendientes,%clave)) pv.aceptar $nick
    else pv.auto $nick
    return
  }
  if ($hget(PV_Rechazados,%clave)) haltdef
  if ($hget(PV_Rechazados,%clave)) return
  if ($hget(PV_Aceptados,%clave)) return
  if ($hget(PV_Pendientes,%clave)) {
    pv.guardar %clave $1-
    haltdef
    return
  }
  if ($pv.modo == auto) {
    pv.auto $nick
    return
  }
  pv.aviso $nick
  pv.guardar %clave $1-
  haltdef
}

; Acciones /me enviadas a una query abierta.
on ^*:ACTION:*:?: {
  var %clave = $pv.clave($nick)
  if ($pv.esauto($nick)) {
    if ($hget(PV_Rechazados,%clave)) hdel PV_Rechazados %clave
    if ($hget(PV_Pendientes,%clave)) pv.aceptar $nick
    else pv.auto $nick
    return
  }
  if ($hget(PV_Rechazados,%clave)) haltdef
  if ($hget(PV_Rechazados,%clave)) return
  if ($hget(PV_Aceptados,%clave)) return
  if ($hget(PV_Pendientes,%clave)) {
    pv.guardar %clave $+(*,$chr(32),$1-)
    haltdef
    return
  }
  if ($pv.modo == auto) {
    pv.auto $nick
    return
  }
  pv.aviso $nick
  pv.guardar %clave $+(*,$chr(32),$1-)
  haltdef
}

; ========================================================================
; VENTANA CON LISTA DE SOLICITUDES PENDIENTES
; ========================================================================

dialog pv_pendientes {
  title "Control de privados by Dramatiik - Solicitudes"
  size -1 -1 680 310
  option pixels
  text "REMITENTE / RED", 12, 14 12 150 20
  text "MENSAJES PREVIOS", 13, 178 12 316 20
  list 10, 14 40 150 210, size vsbar
  text "Selecciona una solicitud", 14, 178 40 316 22
  edit "", 15, 178 68 316 182, multi read autovs vsbar
  button "Aceptar", 20, 508 40 158 30
  button "Ignorar", 22, 508 76 158 30
  button "Rechazar", 21, 508 112 158 30
  button "Autoaceptar", 24, 508 148 158 30
  button "WHOIS", 25, 508 184 158 30
  button "Configuracion", 23, 508 220 158 30
  text "Aceptar: esta sesion. Autoaceptar: guardar el nick para futuras solicitudes.", 11, 14 260 652 18
  text "Ignorar: descartar sin responder. Rechazar: avisar y bloquear en esta sesion.", 46, 14 281 652 18

}

alias pvpendientes {
  pv.mostrar
}

alias pv.mostrar {
  if ($pv.total == 0) return
  if ($dialog(pv_pendientes)) {
    pv.refrescar
    dialog -v pv_pendientes
    return
  }
  dialog -md pv_pendientes pv_pendientes
}

alias pv.refrescar {
  if (!$dialog(pv_pendientes)) return
  var %seleccion = $did(pv_pendientes,10).seltext
  did -r pv_pendientes 10
  var %total = $hget(PV_Pendientes,0).item
  var %i = 1
  while (%i <= %total) {
    var %clave = $hget(PV_Pendientes,%i).item
    var %nick = $hget(PV_Pendientes,%clave)
    var %cid = $gettok(%clave,1,46)
    var %hora = $hget(PV_Horas,%clave)
    var %linea = %cid %nick $+([,%hora,])
    did -a pv_pendientes 10 %linea
    if (%linea == %seleccion) did -c pv_pendientes 10 $did(pv_pendientes,10).lines
    inc %i
  }
  if ($did(pv_pendientes,10).lines == 0) {
    dialog -x pv_pendientes
    return
  }
  did -e pv_pendientes 20,21,22,24,25
  if ($did(pv_pendientes,10).sel == 0) did -c pv_pendientes 10 1
  pv.previa
}

alias pv.auto.refrescar {
  if (!$dialog(pv_config)) return
  var %seleccion = $did(pv_config,40).seltext
  did -r pv_config 40
  var %total = $ini($pv.ruta,Autoaceptados,0)
  var %i = 1
  while (%i <= %total) {
    var %nick = $ini($pv.ruta,Autoaceptados,%i)
    if (%nick) {
      did -a pv_config 40 %nick
      if (%nick == %seleccion) did -c pv_config 40 $did(pv_config,40).lines
    }
    inc %i
  }
  if (!$did(pv_config,40).lines) {
    did -b pv_config 43
  }
  else did -e pv_config 43
}

; La vista previa es local: no abre un PV ni envia los mensajes retenidos.
alias pv.previa {
  if (!$dialog(pv_pendientes)) return
  did -r pv_pendientes 14,15
  var %linea = $did(pv_pendientes,10).seltext
  var %conexion = $gettok(%linea,1,32)
  var %nick = $gettok(%linea,2,32)
  if (!$regex(%conexion,/^[0-9]+$/) || !%nick) {
    did -a pv_pendientes 14 Selecciona una solicitud
    return
  }
  var %clave = $+(%conexion,.,$lower(%nick))
  did -a pv_pendientes 14 %nick - Conexion %conexion
  var %cantidad = $hget(PV_Cantidad,%clave)
  var %i = 1
  while (%i <= %cantidad) {
    var %texto = $hget(PV_Mensajes,$+(%clave,.,%i))
    did -a pv_pendientes 15 $+($strip(%texto),$chr(13),$chr(10))
    inc %i
  }
  if (!%cantidad) did -a pv_pendientes 15 Esperando mensaje...
}

on *:DIALOG:pv_pendientes:sclick:10: {
  pv.previa
}

on *:DIALOG:pv_pendientes:sclick:25: {
  pv.seleccion whois
}

on *:DIALOG:pv_pendientes:sclick:24: {
  pv.seleccion autoaceptar
}

alias pv.whois {
  whois $1
}

alias pv.seleccion {
  if (!$dialog(pv_pendientes)) return
  var %linea = $did(pv_pendientes,10).seltext
  var %cid = $gettok(%linea,1,32)
  var %nick = $gettok(%linea,2,32)
  if (!$regex(%cid,/^[0-9]+$/) || !%nick) {
    echo -s [PV] Selecciona un nick de la lista.
    return
  }
  if ($1 == autoaceptar) {
    pvautoagregar %nick
    pv.refrescar
  }
  elseif ($1 == whois) scid %cid pv.whois %nick
  elseif ($1 == aceptar) scid %cid pv.aceptar %nick
  elseif ($1 == rechazar) scid %cid pv.rechazar %nick
  elseif ($1 == ignorar) scid %cid pv.ignorar %nick
}

on *:DIALOG:pv_pendientes:init:0: {
  pv.refrescar
}

on *:DIALOG:pv_pendientes:sclick:20: {
  pv.seleccion aceptar
}

on *:DIALOG:pv_pendientes:sclick:21: {
  pv.seleccion rechazar
}

on *:DIALOG:pv_pendientes:sclick:22: {
  pv.seleccion ignorar
}

on *:DIALOG:pv_pendientes:sclick:23: {
  pvconfig
}

on *:DIALOG:pv_pendientes:dclick:10: {
  pv.seleccion aceptar
}

on *:DIALOG:pv_config:sclick:42: {
  var %nick = $did($dname,41).text
  if (!$pv.nickvalido(%nick)) {
    echo 4 -s [PV] Ingresa un nick valido, sin espacios, de hasta 32 caracteres.
    return
  }
  pvautoagregar %nick
  did -r $dname 41
}

on *:DIALOG:pv_config:sclick:43: {
  var %nick = $did($dname,40).seltext
  if (!%nick) {
    echo 4 -s [PV] Selecciona un nick de la lista de autoaceptados.
    return
  }
  pvautoquitar %nick
}

on *:DIALOG:pv_config:dclick:40: {
  var %nick = $did($dname,40).seltext
  if (%nick) {
    did -r $dname 41
    did -a $dname 41 %nick
  }
}

; ========================================================================
; CONFIGURACION: ESPERA, ACEPTACION, RECHAZO, MODO, VENTANA Y TIP
; ========================================================================

dialog pv_config {
  title "Control de privados by Dramatiik - Configuracion"
  size -1 -1 520 552
  option pixels
  text "Mensaje de espera (al recibir un PV nuevo):", 10, 14 12 490 18
  edit "", 11, 14 33 492 29, autohs
  text "Mensaje de aceptacion / saludo:", 12, 14 74 490 18
  edit "", 13, 14 95 492 29, autohs
  text "Mensaje de rechazo (/no o boton Rechazar):", 14, 14 136 490 18
  edit "", 15, 14 157 492 29, autohs
  text "Usa {nick} en los mensajes. Ignorar no responde ni bloquea.", 16, 14 199 492 20
  box "Comportamiento de los privados nuevos", 17, 14 226 492 76
  radio "Preguntar antes de aceptar", 20, 28 244 466 22, group
  radio "Aceptar automaticamente", 21, 28 272 466 22
  check "Abrir ventana con los privados pendientes", 22, 18 310 488 22
  check "Aviso emergente junto a la barra de Windows (mIRC Tips)", 23, 18 338 488 22
  box "Nicks autoaceptados (guardados)", 44, 14 369 492 122
  list 40, 26 389 240 88, size vsbar
  edit "", 41, 278 392 216 24, autohs
  button "Agregar nick", 42, 278 425 216 24
  button "Quitar seleccionado", 43, 278 457 216 24
  text "Nuevo nick", 45, 278 374 216 16
  button "Guardar", 30, 266 510 112 28
  button "Cerrar", 31, 394 510 112 28, cancel
}

alias pvconfig {
  if ($dialog(pv_config)) {
    dialog -v pv_config
    return
  }
  dialog -md pv_config pv_config
}

on *:DIALOG:pv_config:init:0: {
  did -a $dname 11 $pv.mensaje(espera)
  did -a $dname 13 $pv.mensaje(aceptacion)
  did -a $dname 15 $pv.mensaje(rechazo)
  if ($pv.modo == auto) did -c $dname 21
  else did -c $dname 20
  if ($pv.usarventana) did -c $dname 22
  if ($pv.usartip) did -c $dname 23
  pv.auto.refrescar
}

on *:DIALOG:pv_config:sclick:30: {
  var %espera = $did($dname,11).text
  var %aceptacion = $did($dname,13).text
  var %rechazo = $did($dname,15).text
  if (($len(%espera) == 0) || ($len(%aceptacion) == 0) || ($len(%rechazo) == 0)) {
    echo 4 -s [PV] Los tres mensajes deben tener texto. Ignorar es silencioso y no bloquea.
    return
  }
  writeini $qt($pv.ruta) Mensajes espera %espera
  writeini $qt($pv.ruta) Mensajes aceptacion %aceptacion
  writeini $qt($pv.ruta) Mensajes rechazo %rechazo
  if ($did($dname,21).state) writeini $qt($pv.ruta) Opciones modo auto
  else writeini $qt($pv.ruta) Opciones modo preguntar
  writeini $qt($pv.ruta) Opciones ventana $did($dname,22).state
  writeini $qt($pv.ruta) Opciones tip $did($dname,23).state
  echo 3 -s [PV] Configuracion guardada. Modo: $pv.modo $+ .
  dialog -x $dname
}




menu menubar {
  Control PV
  .PV pendientes: pvpendientes
  .Configuración: pvconfig
  .Importar autoaceptados: pvautoimportar
  .Exportar autoaceptados: pvautoexportar
  .Ayuda: pvayuda
}

alias pvayuda {
  echo -s [Control PV] PV pendientes permite Aceptar, Ignorar, Rechazar o Autoaceptar cada solicitud.
  echo -s [Control PV] Configuración permite cambiar mensajes, avisos, modo de aceptación y nicks autoaceptados.
  echo -s [Control PV] /si nick acepta; /no nick rechaza; /pvignorar nick descarta sin responder; /pvreset nick reinicia el permiso de esta sesión.
}

alias pv.total {
  var %total = $hget(PV_Pendientes,0).item
  if (!%total) return 0
  return %total
}


; Intercambio de listas por texto, sin depender de selectores de archivos.
dialog pv_importar {
  title "Control PV - Importar autoaceptados"
  size -1 -1 480 360
  option pixels
  text "Pegá hasta 50 nicks, uno por línea. Se agregan sin borrar los guardados.", 10, 14 14 450 36
  edit "", 11, 14 56 450 210, multi return vsbar hexdreams-file
  text "", 12, 14 274 450 36
  button "Importar", 20, 224 318 112 28
  button "Cerrar", 21, 352 318 112 28, cancel
}

alias pvautoimportar {
  if ($dialog(pv_importar)) dialog -v pv_importar
  else dialog -md pv_importar pv_importar
}

on *:DIALOG:pv_importar:sclick:21: {
  dialog -x $dname
}

on *:DIALOG:pv_importar:sclick:20: {
  var %texto = $did($dname,11).text
  var %total = $numtok(%texto,10)
  if (%total > 50) {
    did -ra $dname 12 Importá hasta 50 nicks por vez. No se guardó ningún cambio.
    return
  }
  var %i = 1
  var %validos = 0
  while (%i <= %total) {
    var %nick = $trim($gettok(%texto,%i,10))
    if ($len(%nick)) {
      if (!$pv.nickvalido(%nick)) {
        did -ra $dname 12 Hay una línea con un nick no válido. Corregila antes de importar. No se guardó ningún cambio.
        return
      }
      inc %validos
    }
    inc %i
  }
  if (!%validos) {
    did -ra $dname 12 Pegá al menos un nick.
    return
  }
  var %agregados = 0
  var %i = 1
  while (%i <= %total) {
    var %nick = $lower($trim($gettok(%texto,%i,10)))
    if ($len(%nick)) {
      if (!$pv.esauto(%nick)) {
        writeini $qt($pv.ruta) Autoaceptados %nick 1
        inc %agregados
      }
    }
    inc %i
  }
  pv.auto.refrescar
  did -ra $dname 12 Importación terminada. Nicks nuevos: %agregados $+ . Los existentes se conservaron.
}

dialog pv_exportar {
  title "Control PV - Exportar autoaceptados"
  size -1 -1 480 360
  option pixels
  text "Lista completa: seleccioná el texto y copialo con Ctrl+A y Ctrl+C. Podés guardarlo en un TXT.", 10, 14 14 450 38
  edit "", 11, 14 58 450 240, multi read vsbar hexdreams-file
  button "Cerrar", 21, 352 318 112 28, cancel
}

alias pvautoexportar {
  if ($dialog(pv_exportar)) dialog -x pv_exportar
  dialog -md pv_exportar pv_exportar
}

on *:DIALOG:pv_exportar:init:0: {
  var %total = $ini($pv.ruta,Autoaceptados,0)
  var %i = 1
  var %texto = $null
  while (%i <= %total) {
    var %nick = $ini($pv.ruta,Autoaceptados,%i)
    if (%nick) {
      if ($len(%texto)) var %texto = $+(%texto,$chr(10),%nick)
      else var %texto = %nick
    }
    inc %i
  }
  did -ra $dname 11 %texto
}

on *:DIALOG:pv_exportar:sclick:21: {
  dialog -x $dname
}
