@echo off
REM ==========================================================================
REM  Parte final do INICIAR.bat: espera o S para desligar o sistema.
REM  Roda a partir de uma copia em %TEMP% (o INICIAR.bat pode ser trocado por
REM  uma atualizacao feita pelo site enquanto esta janela esta aberta).
REM ==========================================================================
echo.
echo  Deixe esta janela aberta (pode minimizar).
echo  Para atualizar e reiniciar pelo site: Usuarios ^> Sistema.

:espera
echo.
set "OPCAO="
set /p OPCAO= Para DESLIGAR o sistema, digite S e aperte Enter:
if /i not "%OPCAO%"=="S" goto espera

echo  Desligando...
taskkill /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq TT Tunel*" /T /F >nul 2>nul
taskkill /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq TT Servidor*" /T /F >nul 2>nul
if exist LINK-ATUAL.txt del LINK-ATUAL.txt
echo  Sistema desligado.
timeout /t 2 >nul
exit
