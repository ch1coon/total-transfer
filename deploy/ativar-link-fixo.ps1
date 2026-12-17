# Total Transfer BOL - ativa o link fixo no PC da loja.
# O TUNEL-FIXO.enc (no GitHub) tem o link e o token do tunel CRIPTOGRAFADOS.
# Com o codigo de ativacao (16 letras/numeros), este script decifra e grava o
# TUNEL-FIXO.txt (que nunca vai para o GitHub). Chamado pelo INICIAR.bat.
# Saida: 0 = ativado, 2 = pulou, 1 = codigo errado 3 vezes.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)

$p = (Get-Content -Raw 'TUNEL-FIXO.enc').Trim().Split(':')
if ($p[0] -ne 'v1') { Write-Host '  TUNEL-FIXO.enc em formato desconhecido.' -ForegroundColor Red; exit 1 }
$iter = [int]$p[1]
$salt = [Convert]::FromBase64String($p[2])
$data = [Convert]::FromBase64String($p[3])

Write-Host ''
Write-Host '  ==================================================' -ForegroundColor Yellow
Write-Host '   ATIVAR O LINK FIXO (so na primeira vez)' -ForegroundColor Yellow
Write-Host '  ==================================================' -ForegroundColor Yellow
Write-Host '  Digite o codigo de ativacao (ex.: ABCD-EFGH-JKLM-NPQR).'
Write-Host '  Se nao tiver o codigo agora, aperte so Enter (usa um link temporario).'
for ($i = 0; $i -lt 3; $i++) {
    $code = ((Read-Host '  Codigo') -replace '[^A-Za-z0-9]', '').ToUpper()
    if (-not $code) { exit 2 }
    try {
        $kdf = [System.Security.Cryptography.Rfc2898DeriveBytes]::new($code, $salt, $iter)
        $dk = $kdf.GetBytes(48)
        $aes = [System.Security.Cryptography.Aes]::Create()
        $aes.Key = [byte[]]$dk[0..31]
        $aes.IV = [byte[]]$dk[32..47]
        $plain = $aes.CreateDecryptor().TransformFinalBlock($data, 0, $data.Length)
        $text = [System.Text.Encoding]::UTF8.GetString($plain)
        if ($text -notmatch 'TOKEN=eyJ') { throw 'codigo errado' }
        [System.IO.File]::WriteAllText((Join-Path (Get-Location) 'TUNEL-FIXO.txt'), $text)
        Write-Host '  Link fixo ativado!' -ForegroundColor Green
        exit 0
    } catch {
        Write-Host '  Codigo incorreto. Confira e digite de novo.' -ForegroundColor Red
    }
}
exit 1
