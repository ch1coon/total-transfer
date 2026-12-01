@echo off
REM ==========================================================================
REM  Total Transfer BOL - inicia o sistema + link de acesso (Cloudflare Tunnel)
REM  Basta dar dois cliques neste arquivo.
REM ==========================================================================
title Total Transfer BOL
chcp 65001 >nul
cd /d "%~dp0"

set PORT=3005
set HOST=127.0.0.1
set SECURE_COOKIES=0
set PRECISA_REABRIR=0

echo.
echo  ==========================================
echo         TOTAL TRANSFER BOL - Sistema
echo  ==========================================
echo.

REM --- 1. Programas necessarios (instala na primeira vez) -------------------
set TEM_WINGET=1
where winget >nul 2>nul
if errorlevel 1 set TEM_WINGET=0

where node >nul 2>nul
if not errorlevel 1 goto node_ok
if "%TEM_WINGET%"=="0" goto sem_node
echo  Instalando Node.js... aguarde.
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
if errorlevel 1 goto sem_node
set PRECISA_REABRIR=1
:node_ok

REM Cloudflared: usa o instalado ou o cloudflared.exe desta pasta; se nao houver, baixa.
where cloudflared >nul 2>nul
if not errorlevel 1 goto cloudflared_ok
if exist "%~dp0cloudflared.exe" goto cloudflared_ok
echo  Baixando Cloudflare Tunnel (cerca de 60 MB)... aguarde.
powershell -NoProfile -Command "$ProgressPreference = 'SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; try { Invoke-WebRequest -UseBasicParsing 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile 'cloudflared.exe'; exit 0 } catch { Write-Host $_; exit 1 }"
if errorlevel 1 goto sem_cloudflared
echo  Cloudflare Tunnel baixado.
:cloudflared_ok

if "%PRECISA_REABRIR%"=="1" (
    echo.
    echo  Instalacao concluida!
    echo  FECHE esta janela e de dois cliques no INICIAR.bat de novo.
    echo.
    pause
    exit /b
)

node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 (
    echo  Sua versao do Node.js e antiga. Atualizando...
    winget upgrade -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    echo.
    echo  FECHE esta janela e de dois cliques no INICIAR.bat de novo.
    pause
    exit /b
)

REM --- 2. Ja esta rodando? -----------------------------------------------------
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://localhost:%PORT%/login -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 (
    echo  O sistema JA ESTA ABERTO em outra janela.
    if exist LINK-ATUAL.txt (
        echo  Link atual:
        type LINK-ATUAL.txt
    )
    echo.
    pause
    exit /b
)

REM --- 3. Primeiro acesso: cria o administrador -------------------------------
node server.js setup
if errorlevel 1 (
    echo  Erro na configuracao inicial.
    pause
    exit /b
)

REM --- 4. Sobe o servidor ----------------------------------------------------
echo  Iniciando o sistema...
start "TT Servidor - NAO FECHE" /min cmd /k node server.js

set /a TENTATIVAS=0
:aguarda_servidor
timeout /t 1 /nobreak >nul
set /a TENTATIVAS+=1
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://localhost:%PORT%/login -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 goto servidor_ok
if %TENTATIVAS% lss 20 goto aguarda_servidor
echo.
echo  O servidor nao iniciou. Abra a janela "TT Servidor" na barra de tarefas para ver o erro.
pause
exit /b

:servidor_ok
echo  Sistema rodando em http://localhost:%PORT%

REM --- 5. Sobe o tunel e captura o link -------------------------------------
echo  Criando link de acesso externo... (pode levar ate 30 segundos)
if exist tunnel.log del tunnel.log
if exist LINK-ATUAL.txt del LINK-ATUAL.txt
start "TT Tunel - NAO FECHE" /min cmd /c "cloudflared tunnel --no-autoupdate --url http://localhost:%PORT% 2> tunnel.log"

powershell -NoProfile -Command "$u = $null; for ($i = 0; $i -lt 60 -and -not $u; $i++) { Start-Sleep 1; $t = Get-Content -Raw -ErrorAction SilentlyContinue 'tunnel.log'; if ($t -match 'https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com') { $u = $Matches[0] } }; if ($u) { Set-Content -Path 'LINK-ATUAL.txt' -Value $u; Set-Clipboard -Value $u; Write-Host ''; Write-Host '  ==================================================' -ForegroundColor Yellow; Write-Host '   LINK PARA A EQUIPE (ja copiado, e so colar):' -ForegroundColor Yellow; Write-Host ''; Write-Host ('   ' + $u) -ForegroundColor Green; Write-Host ''; Write-Host '  ==================================================' -ForegroundColor Yellow; Start-Process $u } else { Write-Host '  Nao foi possivel criar o link externo. Veja o arquivo tunnel.log' -ForegroundColor Red; Write-Host '  Neste computador o sistema funciona em http://localhost:%PORT%' }"

echo.
echo  O link tambem fica salvo no arquivo LINK-ATUAL.txt
echo  ATENCAO: o link MUDA toda vez que o sistema for reiniciado.
echo.
echo  Deixe esta janela aberta (pode minimizar).

REM --- 6. Desligar ------------------------------------------------------------
:espera
echo.
set "OPCAO="
set /p OPCAO= Para DESLIGAR o sistema, digite S e aperte Enter:
if /i not "%OPCAO%"=="S" goto espera

echo  Desligando...
taskkill /FI "WINDOWTITLE eq TT Tunel*" /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq TT Servidor*" /T /F >nul 2>nul
if exist LINK-ATUAL.txt del LINK-ATUAL.txt
echo  Sistema desligado.
timeout /t 2 >nul
exit /b

:sem_node
echo.
echo  Falta instalar o Node.js neste computador.
echo    1. Abra https://nodejs.org e baixe a versao LTS ^(botao verde^)
echo    2. Instale com as opcoes padrao ^(Next, Next...^)
echo    3. Depois de instalar, de dois cliques no INICIAR.bat de novo
echo.
start https://nodejs.org
pause
exit /b

:sem_cloudflared
echo.
echo  Nao foi possivel baixar o Cloudflare Tunnel.
echo  Baixe manualmente o arquivo cloudflared-windows-amd64.exe em:
echo    https://github.com/cloudflare/cloudflared/releases/latest
echo  renomeie para cloudflared.exe e coloque nesta pasta:
echo    %~dp0
echo.
pause
exit /b
