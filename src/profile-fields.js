(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DreamsProfileFields=api;})(globalThis,function(){
 'use strict';
 function fields(...sources){const data={};for(const source of sources)for(const[key,value]of Object.entries(source||{}))data[key.toLowerCase().replace(/[-_\s]/g,'')]=value;const take=(...keys)=>{for(const key of keys){const value=data[key];if(typeof value==='string'&&value.trim()&&value!=='#')return value.slice(0,2000);}return null;};const out={};
 const verified=data.verified??data.verificado;if(verified===true||verified===1||['true','1','yes','sí','si'].includes(String(verified).toLowerCase()))out['Usuario verificado']='Sí';
 for(const[label,keys]of [['Género',['gender','sex','genero','género']],['Me interesa',['interests','interestedin','meinteresa']],['Yo quiero',['intent','lookingfor','yoquiero']],['Acerca de mí',['bio','about','aboutme','acercademi','acercademí']],['País',['country','pais','país']],['Registrado',['registered','registeredat','registrationdate','registrado']]]){const value=take(...keys);if(value)out[label]=value;}
 return out;}
 return{fields};
});
