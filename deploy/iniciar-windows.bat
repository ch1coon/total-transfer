@echo off
REM Windows: inicia o servidor. Para iniciar junto com o Windows, crie uma tarefa
REM no "Agendador de Tarefas" apontando para este arquivo (veja o README).
cd /d "%~dp0.."
set PORT=3000
set HOST=127.0.0.1
set SECURE_COOKIES=1
node server.js
