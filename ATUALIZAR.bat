@echo off
REM ==========================================================================
REM  Total Transfer BOL - baixa a versao mais nova do codigo (GitHub) e reinicia.
REM  Os dados (pasta data) NAO sao alterados.
REM ==========================================================================
title TT Atualizar
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo  ==========================================
echo      TOTAL TRANSFER BOL - Atualizacao
echo  ==========================================
echo.

where git >nul 2>nul
if errorlevel 1 (
    echo  Git nao encontrado. Instalando... aguarde.
    winget install -e --id Git.Git --accept-package-agreements --accept-source-agreements
    echo.
    echo  FECHE esta janela e de dois cliques no ATUALIZAR.bat de novo.
    pause
    exit /b
)

if not exist .git (
    echo  Esta pasta nao foi baixada pelo Git ^(git clone^).
    echo  Veja no README a secao "Atualizar o PC da loja".
    pause
    exit /b
)

echo  Desligando o sistema...
taskkill /FI "WINDOWTITLE eq TT Tunel*" /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq TT Servidor*" /T /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq Total Transfer BOL*" /T /F >nul 2>nul
timeout /t 2 /nobreak >nul

echo  Baixando atualizacoes...
git pull --ff-only
if errorlevel 1 (
    echo.
    echo  ERRO ao baixar a atualizacao. Nada foi alterado.
    echo  Se algum arquivo foi editado direto neste PC, avise quem cuida do sistema.
    echo.
    echo  Iniciando o sistema na versao atual...
    timeout /t 3 >nul
    start "" "%~dp0INICIAR.bat"
    exit /b
)

echo.
echo  Atualizado! Iniciando o sistema...
timeout /t 2 >nul
start "" "%~dp0INICIAR.bat"
exit /b
