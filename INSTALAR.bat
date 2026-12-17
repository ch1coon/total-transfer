@echo off
REM ==========================================================================
REM  Total Transfer BOL - INSTALACAO em um PC novo
REM  Instala Git e Node.js, baixa o sistema na pasta escolhida (padrao C:\TotalTransfer),
REM  cria atalhos na area de trabalho e inicia o sistema.
REM  Pode rodar de novo sem problema: o que ja estiver instalado e pulado.
REM ==========================================================================
title Total Transfer BOL - Instalacao
cd /d "%~dp0"

set "REPO=https://github.com/ch1coon/total-transfer.git"

echo.
echo  ==========================================
echo     TOTAL TRANSFER BOL - Instalacao
echo  ==========================================
echo.

REM --- 0. Pasta de instalacao -------------------------------------------------
REM Padrao: a pasta de uma instalacao anterior (pelo atalho da area de trabalho) ou C:\TotalTransfer.
set "PADRAO="
for /f "usebackq delims=" %%d in (`powershell -NoProfile -Command "try { $l = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Total Transfer - INICIAR.lnk'; if (Test-Path $l) { $t = (New-Object -ComObject WScript.Shell).CreateShortcut($l).WorkingDirectory; if ($t -and (Test-Path (Join-Path $t '.git'))) { $t } } } catch {}"`) do set "PADRAO=%%d"
if not defined PADRAO set "PADRAO=C:\TotalTransfer"

:escolher_pasta
echo  Onde instalar o sistema?
echo    [Enter]  instalar em %PADRAO%
echo    E        escolher outra pasta (abre uma janela)
echo    ou digite o caminho completo, ex.: D:\Sistemas\TotalTransfer
set "RESP="
set /p RESP= Sua escolha: 
set "DEST=%PADRAO%"
if exist "%TEMP%\tt_dest.txt" del "%TEMP%\tt_dest.txt"
powershell -NoProfile -STA -Command ^
  "$d = $env:DEST; $r = ([string]$env:RESP).Trim().Trim([char]34); $out = Join-Path $env:TEMP 'tt_dest.txt';" ^
  "function Erro($m) { Set-Content -Path $out -Value ('ERRO:' + $m); exit };" ^
  "if ($r -ieq 'E') { Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.FolderBrowserDialog; $f.Description = 'Escolha a pasta onde o Total Transfer sera instalado'; $f.ShowNewFolderButton = $true; $o = New-Object System.Windows.Forms.Form; $o.TopMost = $true; if ($f.ShowDialog($o) -eq 'OK') { $r = $f.SelectedPath } else { Erro 'Nenhuma pasta escolhida.' } };" ^
  "if ($r) { $d = $r }; $d = $d.TrimEnd('\');" ^
  "if ($d -notmatch '^[A-Za-z]:(\\|$)') { Erro 'Use um caminho completo, com a letra do disco. Ex.: D:\TotalTransfer' };" ^
  "if ($d -match '[^\x20-\x7E]' -or $d -match '[&^%%!]') { Erro 'Use uma pasta sem acentos e sem simbolos especiais.' };" ^
  "if (-not (Test-Path ($d.Substring(0, 2) + '\'))) { Erro ('O disco ' + $d.Substring(0, 2) + ' nao existe neste computador.') };" ^
  "if ($d -match '^[A-Za-z]:$') { $d += '\TotalTransfer' };" ^
  "if (Test-Path $d -PathType Leaf) { Erro 'Esse caminho e um arquivo, nao uma pasta.' };" ^
  "if ((Test-Path $d) -and -not (Test-Path (Join-Path $d '.git')) -and ((Split-Path $d -Leaf) -ne 'TotalTransfer') -and (Get-ChildItem -Force $d | Select-Object -First 1)) { $d = Join-Path $d 'TotalTransfer' };" ^
  "foreach ($x in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:windir)) { if ($x -and ($d + '\').StartsWith($x + '\', 'OrdinalIgnoreCase')) { Erro 'Nao use as pastas Arquivos de Programas ou Windows (precisam de permissao de administrador).' } };" ^
  "Set-Content -Path $out -Value $d"
set "DEST="
if exist "%TEMP%\tt_dest.txt" set /p DEST=<"%TEMP%\tt_dest.txt"
if not defined DEST goto pasta_invalida
if "%DEST:~0,5%"=="ERRO:" goto pasta_invalida
echo.
echo  Instalando em: %DEST%
echo.
goto pasta_ok

:pasta_invalida
echo.
if defined DEST echo  %DEST:~5%
if not defined DEST echo  Nao foi possivel definir a pasta.
echo.
goto escolher_pasta

:pasta_ok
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
REM Pasta existente so serve se estiver vazia (nao sobrescreve dados de ninguem).
if not exist "%DEST%\" goto pasta_livre
dir /b /a "%DEST%" 2>nul | findstr "." >nul
if not errorlevel 1 goto erro_pasta
:pasta_livre

echo  [3/3] Baixando o sistema para %DEST%...
"%GIT%" clone "%REPO%" "%DEST%"
if errorlevel 1 goto erro_clone
goto clone_ok

:atualizar
echo  [3/3] Sistema ja estava instalado, buscando atualizacoes...
"%GIT%" -C "%DEST%" pull --ff-only

:clone_ok
echo  [3/3] Sistema OK

REM --- Atalhos na area de trabalho + iniciar junto com o Windows -----------------
powershell -NoProfile -Command "$d = [Environment]::GetFolderPath('Desktop'); $w = New-Object -ComObject WScript.Shell; foreach ($n in 'INICIAR','ATUALIZAR') { $s = $w.CreateShortcut((Join-Path $d ('Total Transfer - ' + $n + '.lnk'))); $s.TargetPath = Join-Path $env:DEST ($n + '.bat'); $s.WorkingDirectory = $env:DEST; $s.Save() }; $s = $w.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'Total Transfer - INICIAR.lnk')); $s.TargetPath = Join-Path $env:DEST 'INICIAR.bat'; $s.WorkingDirectory = $env:DEST; $s.WindowStyle = 7; $s.Save()"
echo  Atalhos criados na area de trabalho.
echo  O sistema vai abrir sozinho quando o Windows iniciar.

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
echo  A pasta %DEST% ja existe, tem arquivos e nao foi criada por este instalador.
echo  Rode o INSTALAR.bat de novo e escolha outra pasta, ou renomeie/apague essa.
echo  (Se ela tiver uma pasta "data" com dados reais, guarde-a antes!)
pause
exit /b

:erro_clone
echo.
echo  ERRO ao baixar o sistema do GitHub. Verifique a internet e tente de novo.
pause
exit /b
