@echo off
REM Backup do banco. Agende no "Agendador de Tarefas" para rodar todo dia.
REM Troque o destino por uma pasta sincronizada com o Google Drive / OneDrive.
cd /d "%~dp0.."
node server.js backup "%USERPROFILE%\Google Drive\Backups TotalTransfer"
