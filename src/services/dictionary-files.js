'use strict';
const {validate}=require('../writing');
function parseDictionary(text){const value=JSON.parse(String(text).replace(/^\ufeff/,''));if(value.format!=='hexdreams-dictionary'||value.version!==1||!Array.isArray(value.entries)||value.entries.length>500)throw Error('Archivo de diccionario no válido.');const rules=validate({dictionary:value.entries}).dictionary;if(rules.length!==value.entries.length)throw Error('El archivo contiene entradas inválidas o duplicadas.');return rules;}
function serializeDictionary(entries){return JSON.stringify({format:'hexdreams-dictionary',version:1,entries:validate({dictionary:entries}).dictionary},null,2);}
module.exports={parseDictionary,serializeDictionary};
