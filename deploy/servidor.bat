@echo off
REM ==========================================================================
REM  Mantem o servidor do Total Transfer rodando. Chamado pelo INICIAR.bat
REM  (herda NODE, PORT, HOST...). Roda a partir de uma copia em %TEMP%: assim
REM  um "git pull" pode trocar os arquivos da pasta sem atrapalhar este script.
REM   - Codigo 75: reinicio pedido pelo site (a atualizacao ja foi baixada).
REM   - Qualquer outra saida: o servidor caiu; reabre sozinho em 5 segundos.
REM ==========================================================================
set TT_SUPERVISOR=1
:inicio
"%NODE%" server.js >> server.log 2>&1
set "SAIDA=%errorlevel%"
if "%SAIDA%"=="75" goto reinicio
echo  [%date% %time:~0,8%] O servidor parou ^(codigo %SAIDA%^). Reabrindo em 5 segundos...
timeout /t 5 /nobreak >nul
goto inicio
:reinicio
echo  [%date% %time:~0,8%] Reinicio pedido pelo site. Reabrindo...
goto inicio
