'use strict';
const {EventEmitter}=require('node:events');
const INSTALLER_URL='https://github.com/Malekira/HexDroid-Dreams-Windows/releases/latest/download/DreamsIRC-Setup-x64.exe';
class AppUpdates extends EventEmitter {
  constructor({version,installed,updater,openInstaller,install}) {
    super();this.updater=updater;this.openInstaller=openInstaller;this.install=install;this.state={phase:installed?'idle':'portable',currentVersion:version,installed};
    if(!installed)return;
    updater.autoDownload=false;updater.autoInstallOnAppQuit=false;updater.allowPrerelease=false;updater.allowDowngrade=false;
    updater.on('checking-for-update',()=>this.change({phase:'checking',error:null}));
    updater.on('update-available',info=>this.change({phase:'available',version:info.version,error:null}));
    updater.on('update-not-available',()=>this.change({phase:'current',version:null,error:null}));
    updater.on('download-progress',progress=>this.change({phase:'downloading',percent:Math.round(progress.percent)}));
    updater.on('update-downloaded',info=>this.change({phase:'ready',version:info.version,percent:100,error:null}));
    updater.on('error',error=>this.failed(error));
  }
  change(patch){Object.assign(this.state,patch);this.emit('state',this.snapshot());}
  snapshot(){return {...this.state};}
  failed(error){this.change({phase:'error',error:String(error.message||error).slice(0,600)});}
  async action(name){
    if(name==='status')return this.snapshot();
    if(name==='installer'){await this.openInstaller(INSTALLER_URL);return this.snapshot();}
    if(!this.state.installed)throw Error('Instala DreamsIRC para recibir actualizaciones desde la aplicación.');
    if(name==='check'){
      if(['checking','downloading','ready','installing'].includes(this.state.phase))return this.snapshot();
      this.change({phase:'checking',error:null});
      try{await this.updater.checkForUpdates();}catch(error){this.failed(error);}
    }else if(name==='download'){
      if(this.state.phase!=='available')throw Error('Primero busca una nueva versión.');
      this.change({phase:'downloading',percent:0,error:null});
      // Return immediately; progress and completion are delivered as events.
      this.updater.downloadUpdate().catch(error=>this.failed(error));
    }else if(name==='install'){
      if(this.state.phase!=='ready')throw Error('La actualización todavía no está descargada.');
      this.change({phase:'installing'});
      setImmediate(()=>{try{this.install();}catch(error){this.failed(error);}});
    }else throw Error('Acción de actualización no válida.');
    return this.snapshot();
  }
  start(){if(!this.state.installed)return;const check=()=>this.action('check').catch(error=>this.failed(error));this.timer=setTimeout(check,60000);this.timer.unref();this.interval=setInterval(check,24*60*60*1000);this.interval.unref();}
  close(){clearTimeout(this.timer);clearInterval(this.interval);}
}
module.exports={AppUpdates,INSTALLER_URL};
