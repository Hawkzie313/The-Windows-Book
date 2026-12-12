@echo off
rem Builds the installer and files it in builds\<version>\The Windows Book_<version>_x64-setup.exe
cd /d "%~dp0"
where cargo >nul 2>nul || (echo Rust is not installed - get it from https://rustup.rs & pause & exit /b 1)
if not exist node_modules call npm install
call npm run build
if errorlevel 1 (echo. & echo BUILD FAILED - see above. & pause & exit /b 1)
explorer "builds"
