'use strict';
module.exports={
 appId:'org.hexdreams.irc',productName:'DreamsIRC Windows',executableName:'DreamsIRC',
 directories:{output:'dist/installer'},
 artifactName:'DreamsIRC-Setup-x64.${ext}',
 publish:[{provider:'github',owner:'Malekira',repo:'HexDroid-Dreams-Windows',releaseType:'release'}],
 win:{target:[{target:'nsis',arch:['x64']}],icon:'src/assets/app.ico',signAndEditExecutable:false},
 nsis:{oneClick:false,perMachine:false,allowElevation:true,allowToChangeInstallationDirectory:true,createDesktopShortcut:true,createStartMenuShortcut:true,shortcutName:'DreamsIRC Windows',deleteAppDataOnUninstall:false,include:'scripts/installer.nsh',runAfterFinish:true,differentialPackage:true},
};
