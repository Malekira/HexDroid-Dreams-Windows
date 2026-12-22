'use strict';
const fs=require('node:fs'),path=require('node:path');
const {build,Platform,Arch}=require('electron-builder');
const root=path.resolve(__dirname,'..'),appDir=path.join(root,'dist','DreamsIRC-win32-x64');
if(!fs.existsSync(path.join(appDir,'DreamsIRC.exe')))throw Error('Primero genera y prueba el ejecutable Windows.');
// electron-builder skips afterPack for --prepackaged, so provide its update configuration explicitly.
fs.writeFileSync(path.join(appDir,'resources','app-update.yml'),'provider: github\nowner: Malekira\nrepo: HexDroid-Dreams-Windows\nupdaterCacheDir: dreamsirc-updater\n');
build({projectDir:root,prepackaged:appDir,targets:Platform.WINDOWS.createTarget(['nsis'],Arch.x64),config:require('./installer-config.cjs'),publish:'never'}).catch(error=>{console.error(error);process.exitCode=1;});
