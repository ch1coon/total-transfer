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

echo.
echo  ==========================================
echo         TOTAL TRANSFER BOL - Sistema
echo  ==========================================
echo.

REM --- 0. Atualizacao automatica (se houver versao nova no GitHub) -------------
set "GIT="
where git >nul 2>nul && set "GIT=git"
if not defined GIT if exist "%ProgramFiles%\Git\cmd\git.exe" set "GIT=%ProgramFiles%\Git\cmd\git.exe"
if not defined GIT goto atualizacao_fim
if not exist "%~dp0.git" goto atualizacao_fim
REM Tudo num bloco so: o cmd le o bloco inteiro antes de executar, entao e seguro
REM mesmo que o git pull altere este proprio arquivo.
(
    echo  Verificando atualizacoes...
    "%GIT%" rev-parse HEAD > "%TEMP%\tt_antes.txt" 2>nul
    "%GIT%" pull --ff-only -q >nul 2>nul || echo  Nao foi possivel atualizar agora ^(sem internet?^). Seguindo com a versao atual.
    "%GIT%" rev-parse HEAD > "%TEMP%\tt_depois.txt" 2>nul
    fc /b "%TEMP%\tt_antes.txt" "%TEMP%\tt_depois.txt" >nul 2>nul || (
        echo  Sistema atualizado! Reabrindo...
        timeout /t 2 /nobreak >nul
        start "" /d "%~dp0" "%~f0"
        exit
    )
)
:atualizacao_fim

REM --- 1. Node.js (precisa 22.13+, com SQLite embutido) ----------------------
REM Prefere o Node instalado em Program Files (evita um Node antigo no PATH).
set "NODE="
if exist "%ProgramFiles%\nodejs\node.exe" "%ProgramFiles%\nodejs\node.exe" -e "require('node:sqlite')" >nul 2>nul && set "NODE=%ProgramFiles%\nodejs\node.exe"
if defined NODE goto node_ok
node -e "require('node:sqlite')" >nul 2>nul && set "NODE=node"
if defined NODE goto node_ok

echo  Node.js ausente ou antigo (precisa 22.13 ou mais novo).
for /f "delims=" %%v in ('node -v 2^>nul') do echo  Versao encontrada: %%v
echo  Baixando o Node.js (versao LTS)... aguarde.
powershell -NoProfile -Command "$ProgressPreference = 'SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; try { $all = Invoke-RestMethod 'https://nodejs.org/dist/index.json'; $l = $all | Where-Object { $_.lts } | Select-Object -First 1; $v = [string]$l.version; Write-Host ('  Versao: ' + $v); Invoke-WebRequest -UseBasicParsing ('https://nodejs.org/dist/' + $v + '/node-' + $v + '-x64.msi') -OutFile (Join-Path $env:TEMP 'node-instalador.msi'); exit 0 } catch { Write-Host $_; exit 1 }"
if errorlevel 1 goto sem_node
echo  Instalando o Node.js... (clique em SIM se o Windows perguntar)
powershell -NoProfile -Command "try { $p = Start-Process msiexec.exe -ArgumentList '/i', (Join-Path $env:TEMP 'node-instalador.msi'), '/qn', '/norestart' -Verb RunAs -Wait -PassThru; exit $p.ExitCode } catch { exit 1 }"
"%ProgramFiles%\nodejs\node.exe" -e "require('node:sqlite')" >nul 2>nul || goto sem_node
set "NODE=%ProgramFiles%\nodejs\node.exe"
echo  Node.js instalado.
:node_ok

REM --- Cloudflared: usa o instalado ou o cloudflared.exe desta pasta; se nao houver, baixa.
where cloudflared >nul 2>nul
if not errorlevel 1 goto cloudflared_ok
if exist "%~dp0cloudflared.exe" goto cloudflared_ok
echo  Baixando Cloudflare Tunnel (cerca de 60 MB)... aguarde.
powershell -NoProfile -Command "$ProgressPreference = 'SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; try { Invoke-WebRequest -UseBasicParsing 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile 'cloudflared.exe'; exit 0 } catch { Write-Host $_; exit 1 }"
if errorlevel 1 goto sem_cloudflared
echo  Cloudflare Tunnel baixado.
:cloudflared_ok

REM --- 2. Ja esta rodando? -----------------------------------------------------
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:%PORT%/login -TimeoutSec 5 | Out-Null; exit 0 } catch { exit 1 }"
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
"%NODE%" server.js setup
if errorlevel 1 (
    echo  Erro na configuracao inicial.
    pause
    exit /b
)

REM --- 4. Sobe o servidor ----------------------------------------------------
echo  Iniciando o sistema...
if exist server.log del server.log
start "TT Servidor - NAO FECHE" /min cmd /k ""%NODE%" server.js > server.log 2>&1"

set /a TENTATIVAS=0
:aguarda_servidor
timeout /t 1 /nobreak >nul
set /a TENTATIVAS+=1
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:%PORT%/login -TimeoutSec 5 | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 goto servidor_ok
if %TENTATIVAS% lss 30 goto aguarda_servidor
echo.
echo  O servidor nao iniciou. Mensagens do servidor:
echo  ------------------------------------------
if exist server.log type server.log
echo  ------------------------------------------
echo  Mande uma foto desta tela para o suporte.
taskkill /FI "WINDOWTITLE eq TT Servidor*" /T /F >nul 2>nul
pause
exit /b

:servidor_ok
echo  Sistema rodando em http://localhost:%PORT%

REM --- 5. Sobe o tunel e captura o link -------------------------------------
if exist tunnel.log del tunnel.log
if exist LINK-ATUAL.txt del LINK-ATUAL.txt
REM Link fixo: na primeira vez, pede o codigo de ativacao e decifra o TUNEL-FIXO.enc (vem do GitHub).
if not exist TUNEL-FIXO.txt if exist TUNEL-FIXO.enc powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy\ativar-link-fixo.ps1"
REM Link fixo configurado? Usa ele; senao, link temporario.
if exist TUNEL-FIXO.txt goto tunel_fixo
echo  Criando link de acesso externo... (pode levar ate 30 segundos)
start "TT Tunel - NAO FECHE" /min cmd /c "cloudflared tunnel --no-autoupdate --url http://127.0.0.1:%PORT% 2> tunnel.log"

powershell -NoProfile -Command "$u = $null; for ($i = 0; $i -lt 60 -and -not $u; $i++) { Start-Sleep 1; $t = Get-Content -Raw -ErrorAction SilentlyContinue 'tunnel.log'; if ($t -match 'Registered tunnel connection' -and $t -match 'https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com') { $u = $Matches[0] } }; if ($u) { Set-Content -Path 'LINK-ATUAL.txt' -Value $u; Set-Clipboard -Value $u; Write-Host '  Link criado, aguardando ele ficar acessivel...'; $ok = $false; for ($j = 0; $j -lt 45 -and -not $ok; $j++) { Start-Sleep 3; try { Invoke-WebRequest -UseBasicParsing ($u + '/login') -TimeoutSec 5 | Out-Null; $ok = $true } catch {} }; if (-not $ok) { Write-Host '  O link ainda nao respondeu; se nao abrir, espere 1-2 minutos e aperte F5.' -ForegroundColor Yellow }; Write-Host ''; Write-Host '  ==================================================' -ForegroundColor Yellow; Write-Host '   LINK PARA A EQUIPE (ja copiado, e so colar):' -ForegroundColor Yellow; Write-Host ''; Write-Host ('   ' + $u) -ForegroundColor Green; Write-Host ''; Write-Host '  ==================================================' -ForegroundColor Yellow; Start-Process $u } else { $t = Get-Content -Raw -ErrorAction SilentlyContinue 'tunnel.log'; if ($t -match 'status 429') { Write-Host '  A Cloudflare recusou criar um link novo agora (muitos links criados em pouco tempo).' -ForegroundColor Red; Write-Host '  Espere uns 30 minutos, desligue (S + Enter) e abra o INICIAR de novo.' -ForegroundColor Red } else { Write-Host '  Nao foi possivel criar o link externo. Veja o arquivo tunnel.log' -ForegroundColor Red }; Write-Host '  Neste computador o sistema funciona em http://localhost:%PORT%' }"

echo.
echo  O link tambem fica salvo no arquivo LINK-ATUAL.txt
echo  ATENCAO: o link MUDA toda vez que o sistema for reiniciado.
echo  Para ter um link que nunca muda, veja "Link fixo" no README.
goto rodando

:tunel_fixo
set "TF_LINK="
set "TF_TOKEN="
for /f "usebackq tokens=1,2" %%a in (`powershell -NoProfile -Command "$t = Get-Content -Raw 'TUNEL-FIXO.txt'; $l = [regex]::Match($t, 'https://[A-Za-z0-9.-]+').Value; $k = [regex]::Match($t, 'eyJ[A-Za-z0-9+/_=-]{40,}').Value; if ($l -and $k) { $l + ' ' + $k }"`) do (
    set "TF_LINK=%%a"
    set "TF_TOKEN=%%b"
)
if not defined TF_TOKEN (
    echo  O arquivo TUNEL-FIXO.txt esta incompleto. Rode o CONFIGURAR-LINK-FIXO.bat de novo.
    echo  Usando um link temporario por enquanto...
    start "TT Tunel - NAO FECHE" /min cmd /c "cloudflared tunnel --no-autoupdate --url http://127.0.0.1:%PORT% 2> tunnel.log"
    goto rodando
)
echo  Conectando o link fixo %TF_LINK% ...
REM O token vai por variavel de ambiente (nao aparece na lista de processos).
set "TUNNEL_TOKEN=%TF_TOKEN%"
start "TT Tunel - NAO FECHE" /min cmd /c "cloudflared tunnel --no-autoupdate run 2> tunnel.log"
set "TUNNEL_TOKEN="
set "TF_TOKEN="
powershell -NoProfile -Command "$u = '%TF_LINK%'; $ok = $false; for ($i = 0; $i -lt 60 -and -not $ok; $i++) { Start-Sleep 1; $t = Get-Content -Raw -ErrorAction SilentlyContinue 'tunnel.log'; if ($t -match 'Registered tunnel connection') { $ok = $true } }; if (-not $ok) { $t = Get-Content -Raw -ErrorAction SilentlyContinue 'tunnel.log'; if ($t -match 'Unauthorized|invalid|token') { Write-Host '  O token do link fixo foi recusado. Rode o CONFIGURAR-LINK-FIXO.bat de novo.' -ForegroundColor Red } else { Write-Host '  Nao foi possivel conectar o link fixo (sem internet?). Veja o arquivo tunnel.log' -ForegroundColor Red }; Write-Host '  Neste computador o sistema funciona em http://localhost:%PORT%'; exit }; $web = $false; for ($j = 0; $j -lt 20 -and -not $web; $j++) { try { Invoke-WebRequest -UseBasicParsing ($u + '/login') -TimeoutSec 5 | Out-Null; $web = $true } catch { Start-Sleep 3 } }; if (-not $web) { Write-Host '  Tunel conectado, mas o link ainda nao respondeu. Confira no painel da Cloudflare se o endereco do servico e http://127.0.0.1:%PORT%' -ForegroundColor Yellow }; Set-Content -Path 'LINK-ATUAL.txt' -Value $u; Set-Clipboard -Value $u; Write-Host ''; Write-Host '  ==================================================' -ForegroundColor Yellow; Write-Host '   LINK DO SISTEMA (fixo, nao muda):' -ForegroundColor Yellow; Write-Host ''; Write-Host ('   ' + $u) -ForegroundColor Green; Write-Host ''; Write-Host '  ==================================================' -ForegroundColor Yellow; if ($web) { Start-Process $u }"

:rodando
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
echo  Nao foi possivel instalar o Node.js automaticamente.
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
