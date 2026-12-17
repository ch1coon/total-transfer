@echo off
REM ==========================================================================
REM  Total Transfer BOL - configura o LINK FIXO (Cloudflare Tunnel com dominio)
REM  Rode uma vez so, no PC da loja. Veja o passo a passo em "Link fixo" no README.
REM  Ele grava o arquivo TUNEL-FIXO.txt (fica so neste PC, nao vai pro GitHub).
REM ==========================================================================
title Total Transfer BOL - Link fixo
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Write-Host ''; Write-Host '  CONFIGURAR LINK FIXO' -ForegroundColor Yellow; Write-Host '';" ^
  "$l = (Read-Host '  1) Cole o endereco do sistema (ex.: https://sistema.totaltransfer.com.br)').Trim();" ^
  "if ($l -notmatch '^https?://') { $l = 'https://' + $l }; $l = [regex]::Match(($l -replace '^http://', 'https://'), 'https://[A-Za-z0-9.-]+').Value;" ^
  "if ($l -notmatch '^https://[a-z0-9-]+(\.[a-z0-9-]+)+$') { Write-Host '  Endereco invalido.' -ForegroundColor Red; exit 1 };" ^
  "Write-Host ''; Write-Host '  2) Cole o token do tunel. Pode colar o comando inteiro que a Cloudflare mostra' ; Write-Host '     (cloudflared.exe service install eyJ...). Clique com o botao direito para colar.';" ^
  "$t = Read-Host '  Token'; $k = [regex]::Match($t, 'eyJ[A-Za-z0-9+/_=-]{40,}').Value;" ^
  "if (-not $k) { Write-Host '  Nao encontrei o token (ele comeca com eyJ).' -ForegroundColor Red; exit 1 };" ^
  "Set-Content -Path 'TUNEL-FIXO.txt' -Value ('# Link fixo do Total Transfer. NAO compartilhe este arquivo.', ('LINK=' + $l), ('TOKEN=' + $k));" ^
  "Write-Host ''; Write-Host ('  Pronto! Link fixo: ' + $l) -ForegroundColor Green; Write-Host '  Agora feche o sistema (se estiver aberto) e abra o INICIAR.bat de novo.'"
if errorlevel 1 echo  Nada foi gravado. Rode este arquivo de novo.
echo.
pause
