'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { version } = require('../package.json');
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const appDir = path.join(dist, 'HexDreamsIRC-win32-x64');
if (!fs.existsSync(path.join(appDir, 'HexDreamsIRC.exe'))) throw new Error('Primero ejecuta npm run build:win.');
const launcher = `@echo off
setlocal
set "DREAMS_LOG_DIR=%APPDATA%\\HexDroidDreams-Desktop"
if not exist "%DREAMS_LOG_DIR%" mkdir "%DREAMS_LOG_DIR%"
echo HexDreams IRC - Inicio con diagnostico
echo El registro se guardara en "%DREAMS_LOG_DIR%\\launcher.log"
pushd "%~dp0"
"%~dp0HexDreamsIRC.exe" --enable-logging=file --log-file="%DREAMS_LOG_DIR%\\chromium.log" > "%DREAMS_LOG_DIR%\\launcher.log" 2>&1
set "DREAMS_EXIT=%ERRORLEVEL%"
echo Codigo de salida: %DREAMS_EXIT% >> "%DREAMS_LOG_DIR%\\launcher.log"
popd
echo Si no aparece la ventana, envia launcher.log y startup.log de esa carpeta.
pause
exit /b %DREAMS_EXIT%
`;
fs.writeFileSync(path.join(appDir, 'Iniciar-con-diagnostico.cmd'), launcher.replace(/\n/g, '\r\n'));
fs.copyFileSync(path.join(root, 'docs', 'AVISOS-DEL-SISTEMA.md'), path.join(appDir, 'AVISOS-DEL-SISTEMA.md'));
fs.copyFileSync(path.join(root, 'README.md'), path.join(appDir, 'LEEME.md'));
fs.copyFileSync(path.join(root, 'scripts', 'sign-personal.ps1'), path.join(appDir, 'sign-personal.ps1'));
fs.copyFileSync(path.join(root, 'docs', 'FIRMA-PERSONAL.md'), path.join(appDir, 'FIRMA-PERSONAL.md'));
fs.cpSync(path.join(root, 'extras'), path.join(appDir, 'Extras'), {recursive:true});
if(fs.existsSync(path.join(root,'addons')))fs.cpSync(path.join(root,'addons'),path.join(appDir,'Extras'),{recursive:true});
fs.mkdirSync(path.join(appDir,'Scripts'),{recursive:true});
fs.writeFileSync(path.join(appDir,'Scripts','LEEME.txt'),'Carpeta predeterminada para scripts .hex y addons compatibles .mrc/.xcr.\r\nLa aplicación recuerda la última carpeta que elegiste.\r\n');
const mircExamples=path.join(appDir,'Extras','mIRC');
fs.mkdirSync(mircExamples,{recursive:true});
for(const file of ['moderacion-basica.mrc','avisos-join.mrc'])fs.copyFileSync(path.join(root,'docs','examples',file),path.join(mircExamples,file));
fs.copyFileSync(path.join(root,'docs','PRUEBA-MIRC-WINDOWS.md'),path.join(appDir,'PRUEBA-COMPATIBILIDAD.md'));
fs.copyFileSync(path.join(root,'docs','TATETI.md'),path.join(appDir,'Extras','TATETI-LEEME.md'));
fs.copyFileSync(path.join(root,'docs','PRIVADOS-V87.md'),path.join(appDir,'CONTROL-PRIVADOS-V87.md'));
fs.copyFileSync(path.join(root,'test','fixtures','mirc','Control_Privados_mIRC_v87.mrc'),path.join(mircExamples,'Control_Privados_mIRC_v87.mrc'));
for(const file of ['ignorakuerys.xcr','PVGuard.mrc'])fs.copyFileSync(path.join(root,'test','fixtures','mirc',file),path.join(mircExamples,file));
fs.copyFileSync(path.join(root,'docs','PANELES-MIRC.md'),path.join(mircExamples,'PANELES.md'));
fs.copyFileSync(path.join(root,'docs','COMPATIBILIDAD-MIRC.md'),path.join(mircExamples,'ALCANCE.md'));
const isolatedLauncher='@echo off\r\nsetlocal\r\nstart "" "%~dp0HexDreamsIRC.exe" "--user-data-dir=%~dp0Datos-Prueba-Compatibilidad"\r\n';
fs.writeFileSync(path.join(appDir,'Probar-compatibilidad.cmd'),isolatedLauncher);
const zipPath = path.join(dist, `HexDreams-IRC-${version}-Windows-x64.zip`);
fs.rmSync(zipPath, { force: true });
if (process.platform === 'win32') {
  // Arguments are delivered through the environment, not interpolated into PowerShell code.
  execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Compress-Archive -LiteralPath $env:DREAMS_PACKAGE_SOURCE -DestinationPath $env:DREAMS_PACKAGE_ZIP -Force'], { env: { ...process.env, DREAMS_PACKAGE_SOURCE: appDir, DREAMS_PACKAGE_ZIP: zipPath }, stdio: 'inherit' });
} else execFileSync('zip', ['-qr', zipPath, path.basename(appDir)], { cwd: dist, stdio: 'inherit' });
console.log(zipPath);
