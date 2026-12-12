@echo off
rem Runs the book from source (debug build, DevTools allowed)
cd /d "%~dp0"
if not exist node_modules call npm install
call npm start
