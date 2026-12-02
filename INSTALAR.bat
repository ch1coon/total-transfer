@echo off
REM ==========================================================================
REM  Total Transfer BOL - INSTALACAO em um PC novo
REM  Instala Git e Node.js, baixa o sistema em C:\TotalTransfer,
REM  cria atalhos na area de trabalho e inicia o sistema.
REM  Pode rodar de novo sem problema: o que ja estiver instalado e pulado.
REM ==========================================================================
title Total Transfer BOL - Instalacao
cd /d "%~dp0"

set "REPO=https://github.com/ch1coon/total-transfer.git"
set "DEST=C:\TotalTransfer"

echo.
echo  ==========================================
echo     TOTAL TRANSFER BOL - Instalacao
echo  ==========================================
echo.
echo  O Windows vai pedir permissao de administrador ate 2 vezes
echo  (uma para o Git e outra para o Node.js). Clique em SIM.
echo.

REM --- 1. Git -------------------------------------------------------------------
set "GIT="
where git >nul 2>nul
if not errorlevel 1 set "GIT=git"
if not defined GIT if exist "C:\Program Files\Git\cmd\git.exe" set "GIT=C:\Program Files\Git\cmd\git.exe"
if defined GIT goto git_ok

echo  [1/3] Baixando o Git...
powershell -NoProfile -Command "$ProgressPreference = 'SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; try { $r = Invoke-RestMethod 'https://api.github.com/repos/git-for-windows/git/releases/latest'; $a = $r.assets | Where-Object { $_.name -match '^Git-[0-9.]+-64-bit\.exe$' } | Select-Object -First 1; Invoke-WebRequest -UseBasicParsing $a.browser_download_url -OutFile (Join-Path $env:TEMP 'git-instalador.exe'); exit 0 } catch { Write-Host $_; exit 1 }"
if errorlevel 1 goto erro_download
echo  [1/3] Instalando o Git... (clique em SIM se o Windows perguntar)
powershell -NoProfile -Command "try { $p = Start-Process (Join-Path $env:TEMP 'git-instalador.exe') -ArgumentList '/VERYSILENT','/NORESTART','/NOCANCEL','/SP-','/SUPPRESSMSGBOXES' -Verb RunAs -Wait -PassThru; exit $p.ExitCode } catch { exit 1 }"
if not exist "C:\Program Files\Git\cmd\git.exe" goto erro_git
set "GIT=C:\Program Files\Git\cmd\git.exe"
:git_ok
echo  [1/3] Git OK

REM --- 2. Node.js (versao com SQLite embutido) --------------------------------
set "NODE="
if exist "%ProgramFiles%\nodejs\node.exe" "%ProgramFiles%\nodejs\node.exe" -e "require('node:sqlite')" >nul 2>nul && set "NODE=ok"
if not defined NODE node -e "require('node:sqlite')" >nul 2>nul && set "NODE=ok"
if defined NODE goto node_ok
for /f "delims=" %%v in ('node -v 2^>nul') do echo  Node.js antigo encontrado ^(%%v^), instalando versao nova...

echo  [2/3] Baixando o Node.js (versao LTS)...
powershell -NoProfile -Command "$ProgressPreference = 'SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; try { $all = Invoke-RestMethod 'https://nodejs.org/dist/index.json'; $l = $all | Where-Object { $_.lts } | Select-Object -First 1; $v = [string]$l.version; Write-Host ('  Versao: ' + $v); Invoke-WebRequest -UseBasicParsing ('https://nodejs.org/dist/' + $v + '/node-' + $v + '-x64.msi') -OutFile (Join-Path $env:TEMP 'node-instalador.msi'); exit 0 } catch { Write-Host $_; exit 1 }"
if errorlevel 1 goto erro_download
echo  [2/3] Instalando o Node.js... (clique em SIM se o Windows perguntar)
powershell -NoProfile -Command "try { $p = Start-Process msiexec.exe -ArgumentList '/i', (Join-Path $env:TEMP 'node-instalador.msi'), '/qn', '/norestart' -Verb RunAs -Wait -PassThru; exit $p.ExitCode } catch { exit 1 }"
"%ProgramFiles%\nodejs\node.exe" -e "require('node:sqlite')" >nul 2>nul || goto erro_node
:node_ok
echo  [2/3] Node.js OK

REM --- 3. Baixa o sistema ---------------------------------------------------------
if exist "%DEST%\.git" goto atualizar
if exist "%DEST%" goto erro_pasta

echo  [3/3] Baixando o sistema para %DEST%...
"%GIT%" clone "%REPO%" "%DEST%"
if errorlevel 1 goto erro_clone
goto clone_ok

:atualizar
echo  [3/3] Sistema ja estava instalado, buscando atualizacoes...
"%GIT%" -C "%DEST%" pull --ff-only

:clone_ok
echo  [3/3] Sistema OK

REM --- Atalhos na area de trabalho ------------------------------------------------
powershell -NoProfile -Command "$d = [Environment]::GetFolderPath('Desktop'); $w = New-Object -ComObject WScript.Shell; foreach ($n in 'INICIAR','ATUALIZAR') { $s = $w.CreateShortcut((Join-Path $d ('Total Transfer - ' + $n + '.lnk'))); $s.TargetPath = 'C:\TotalTransfer\' + $n + '.bat'; $s.WorkingDirectory = 'C:\TotalTransfer'; $s.Save() }"
echo  Atalhos criados na area de trabalho.

REM --- Recarrega o PATH (programas recem-instalados) e inicia -----------------
for /f "usebackq delims=" %%p in (`powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"`) do set "PATH=%%p"

echo.
echo  ==========================================
echo   INSTALACAO CONCLUIDA!
echo   Use o atalho "Total Transfer - INICIAR"
echo   na area de trabalho para abrir o sistema.
echo  ==========================================
echo.
echo  Iniciando o sistema agora...
timeout /t 3 >nul
start "" /d "%DEST%" "%DEST%\INICIAR.bat"
exit /b

:erro_download
echo.
echo  ERRO ao baixar. Verifique a internet e rode o INSTALAR.bat de novo.
pause
exit /b

:erro_git
echo.
echo  O Git nao foi instalado (a permissao de administrador foi negada?).
echo  Rode o INSTALAR.bat de novo e clique em SIM quando o Windows perguntar.
pause
exit /b

:erro_node
echo.
echo  O Node.js nao foi instalado (a permissao de administrador foi negada?).
echo  Rode o INSTALAR.bat de novo e clique em SIM quando o Windows perguntar.
pause
exit /b

:erro_pasta
echo.
echo  A pasta %DEST% ja existe, mas nao foi criada por este instalador.
echo  Renomeie ou apague essa pasta e rode o INSTALAR.bat de novo.
echo  (Se ela tiver uma pasta "data" com dados reais, guarde-a antes!)
pause
exit /b

:erro_clone
echo.
echo  ERRO ao baixar o sistema do GitHub. Verifique a internet e tente de novo.
pause
exit /b
