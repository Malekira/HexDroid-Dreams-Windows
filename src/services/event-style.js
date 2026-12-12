'use strict';
const types={notify:['04','CONTACTOS'],tracking:['04','SEGUIMIENTO'],tracker:['04','SEGUIMIENTO'],clones:['07','CLONES'],nick:['09','CAMBIO DE NICK'],'nick-history':['13','NICKS ANTERIORES']};
function format(data){const category=data.category||(data.kind==='tracking'?'tracking':'notify'),spec=types[category]||types.tracking;const arrow=category==='notify'&&typeof data.online==='boolean'?(data.online?' →':' ←'):'';return '\x03'+spec[0]+'['+spec[1]+']'+arrow+' '+data.text+'\x0f';}
module.exports={format};
