# Total Transfer BOL — Dashboard, CRM & Produção

Sistema multiusuário: todos os usuários compartilham os mesmos dados, cada um com login próprio,
e o administrador define quais módulos cada pessoa acessa.

- **Não precisa instalar pacotes**: só o [Node.js](https://nodejs.org) versão **22.13 ou mais nova** (recomendado: a versão LTS mais recente).
- Os dados ficam em `data/` (banco `totaltransfer.db` + imagens em `data/uploads/`). **É essa pasta que precisa de backup.**
- As alterações de um usuário aparecem para os outros em até ~4 segundos.

## Estrutura

| Arquivo | O que é |
|---|---|
| `server.js` | Servidor (login, banco SQLite, API, arquivos) |
| `public/index.html` | O sistema (cópia adaptada do HTML original — **edite este daqui em diante**) |
| `public/tt-sync.js` | Sincronização com o servidor (substitui o localStorage) |
| `public/tt-ui.js` | Usuário logado, permissões, gestão de usuários |
| `public/tt-aplicacao.js` | Setores do pedido (checkbox) e Entrada de Aplicação nas peças |
| `public/tt-caixa.js` | Módulo 9 — Fluxo de Caixa (lançamentos de entrada/saída, KPIs, gráficos, CSV, comprovantes, recibo) |
| `public/login.html` | Tela de login |
| `deploy/` | Scripts para Linux (systemd) e Windows |

## Testar no seu computador

```bash
cp .env.example .env          # ajuste PORT etc. (opcional)
npm run create-admin -- admin SuaSenhaForte "Seu Nome"
npm start
```

Abra `http://localhost:<PORT>` (o `.env.example` usa 3005; sem `.env`, o padrão é 3000) e entre com o usuário criado.

> Use sempre `npm start` / `npm run ...` para que o `.env` seja carregado. Rodando
> `node server.js` direto, o `.env` é ignorado. No primeiro acesso o sistema é
populado com os dados de exemplo do HTML.

Em **Usuários** (canto inferior do menu, só para administradores) crie os demais usuários e
marque os módulos de cada um.

---

## Windows: jeito mais rápido (sem domínio)

**PC novo, sem nada instalado:** aperte **Win + R**, cole a linha abaixo e dê Enter. Ela baixa o
[INSTALAR.bat](https://raw.githubusercontent.com/ch1coon/total-transfer/main/INSTALAR.bat) e já
o executa. Se baixar pelo navegador, ele salva como `.txt`: renomeie para `INSTALAR.bat`.

```
cmd /c curl -fsSL -o "%TEMP%\INSTALAR.bat" https://raw.githubusercontent.com/ch1coon/total-transfer/main/INSTALAR.bat && "%TEMP%\INSTALAR.bat"
```

Primeiro ele pergunta
**onde instalar**: Enter usa `C:\TotalTransfer`, **E** abre uma janela para escolher a pasta, ou
digite o caminho completo (ex.: `D:\Sistemas\TotalTransfer`). Use uma pasta sem acentos e fora de
"Arquivos de Programas". Depois ele instala Git e Node.js, baixa o sistema, cria atalhos na área
de trabalho e já inicia. Os passos deste guia que citam `C:\TotalTransfer` valem para a pasta
escolhida.

Uso no dia a dia:

1. Dê dois cliques no atalho **Total Transfer - INICIAR** (ou em `INICIAR.bat`). Ele primeiro
   baixa a versão nova do sistema, se houver (sem internet, segue com a versão atual).
2. Na primeira vez ele baixa o Cloudflare Tunnel e pergunta o login e a senha do administrador.
3. O link de acesso (`https://...trycloudflare.com`) aparece na tela, já copiado — é só colar
   no WhatsApp da equipe. Também fica salvo em `LINK-ATUAL.txt`.
4. Para desligar: digite **S** e Enter na janela do INICIAR.

O link temporário **muda toda vez que o sistema é reiniciado** (o link fixo, não).

**Iniciar junto com o Windows:** o `INSTALAR.bat` já coloca o INICIAR na pasta de
inicialização do Windows (`Win+R` → `shell:startup`). O sistema abre sozinho, minimizado,
quando alguém entra no Windows. Se o PC pede senha ao ligar, ele só abre depois do login.
Para não iniciar sozinho, apague o atalho dessa pasta.

### Link fixo (com domínio)

Com um domínio, o link vira algo como `https://sistema.totaltransfer.com.br` e **nunca muda**.
O sistema continua rodando no PC da loja, com o mesmo `INICIAR.bat`. Custo: só o domínio
(~R$ 40/ano). A Cloudflare é grátis.

**1. Domínio** (uma vez, em qualquer computador)
1. Registre o domínio no [Registro.br](https://registro.br).
2. Na [Cloudflare](https://dash.cloudflare.com): **Adicionar um domínio** → plano **Free**. Ela
   mostra dois **servidores DNS** (nameservers). No Registro.br, abra o domínio → **DNS** →
   **Alterar servidores DNS** e coloque os dois da Cloudflare. A ativação leva de minutos a
   algumas horas, e a Cloudflare avisa por e-mail.

**2. Túnel** (uma vez, em qualquer computador)
1. Na Cloudflare: **Zero Trust → Redes → Túneis → Criar um túnel** → **Cloudflared** →
   nome `loja`.
2. A tela mostra comandos de instalação. Escolha **Windows** e **copie o comando**
   (`cloudflared.exe service install eyJ...`). **Não precisa rodar esse comando.** Mande ele
   para você mesmo (WhatsApp/e-mail) para usar no PC da loja.
3. Avance para **Nomes de host públicos**: subdomínio `sistema`, domínio
   `totaltransfer.com.br`, Tipo **HTTP**, URL **`127.0.0.1:3005`**. Use `127.0.0.1`, não
   `localhost`. Salve.

**3. No PC da loja** (uma vez)

Jeito automático: o arquivo `TUNEL-FIXO.enc` (no GitHub) tem o link e o token **criptografados**.
Na primeira vez que o `INICIAR.bat` encontra esse arquivo, ele pede o **código de ativação**
(16 letras, ex.: `ABCD-EFGH-JKLM-NPQR`). Digite o código uma vez e pronto: ele grava o
`TUNEL-FIXO.txt` e usa o link fixo dali em diante. O código **não fica no GitHub**: guarde-o
com você. Sem o código, aperte só Enter e o sistema usa o link temporário.

Jeito manual (se não tiver o `TUNEL-FIXO.enc` ou o código):
1. Abra o `INICIAR.bat` para ele baixar a versão nova, depois feche o sistema (**S** + Enter).
2. Dê dois cliques em **`CONFIGURAR-LINK-FIXO.bat`**: cole o endereço
   (`https://sistema.totaltransfer.com.br`) e depois o comando copiado no passo 2.
3. Abra o `INICIAR.bat`. Ele conecta o link fixo e mostra o endereço na tela.

O token fica só no arquivo `TUNEL-FIXO.txt` do PC da loja (ele não vai para o GitHub). Ele
**não dá acesso à sua conta** da Cloudflare: só permite ligar esse túnel. Se o PC for
comprometido, apague o túnel no painel da Cloudflare e crie outro. Para voltar ao link
temporário, apague o `TUNEL-FIXO.txt`.

---

## Atualizar o PC da loja (Git)

O código fica num repositório **público** no GitHub (o PC da loja baixa sem precisar de senha). Os dados (`data/`) e o `.env` nunca vão
para o GitHub (estão no `.gitignore`).

**Na sua máquina**, depois de alterar algo:
```bash
git add -A
git commit -m "descreva a mudança"
git push
```

**No PC da loja — só na primeira vez:**
1. Instale o Git: `winget install -e --id Git.Git` (ou https://git-scm.com).
2. No Prompt de Comando: `git clone https://github.com/USUARIO/REPOSITORIO.git C:\TotalTransfer`
   (o Windows abre o navegador para entrar na conta do GitHub).
3. Se já existia uma instalação copiada à mão, mova a pasta `data/` antiga para dentro de
   `C:\TotalTransfer` **com o sistema desligado**.
4. Use o `INICIAR.bat` normalmente.

**No PC da loja — para atualizar:** o `INICIAR.bat` já atualiza sozinho toda vez que é aberto.

**Pelo site (sem ir até o PC):** um administrador abre **Usuários → aba Sistema**.
- **Verificar atualizações** mostra as versões novas que existem no GitHub.
- **Atualizar e reiniciar agora** baixa a versão nova e reinicia só o servidor, em poucos segundos.
- O link não muda e os dados não são mexidos. A tela de quem está usando volta sozinha.
- Para funcionar, o sistema precisa ter sido aberto por um `INICIAR.bat` desta versão ou mais nova.

**Se o servidor travar ou fechar sozinho:** ele reabre em 5 segundos. Isso é feito pelo
`deploy\servidor.bat`, que o `INICIAR.bat` usa.

Se o sistema já estiver rodando, também dá para usar o **`ATUALIZAR.bat`**. Ele desliga tudo,
baixa a versão nova e inicia de novo; com o link temporário, o link muda. Peça para a equipe
apertar F5.

> Não edite arquivos direto no PC da loja — faça as mudanças aqui e envie pelo Git.

---

## Colocar no ar com domínio (avançado: serviço do Windows ou VPS)

> Para o PC da loja com o `INICIAR.bat`, use o passo a passo **"Link fixo (com domínio)"** acima,
> que é mais simples. Esta seção é para rodar como serviço (sem janela) ou numa VPS.

O mesmo passo a passo serve para o **PC da loja** ou para uma **VPS**. Usamos o
**Cloudflare Tunnel** (gratuito): ele publica o sistema em `https://seudominio.com.br` com HTTPS,
sem abrir portas no roteador e funcionando mesmo com CGNAT da operadora.

### 1. Domínio
1. Registre o domínio no [Registro.br](https://registro.br) (~R$ 40/ano).
2. Crie uma conta gratuita na [Cloudflare](https://dash.cloudflare.com), adicione o domínio
   (plano Free) e troque os **servidores DNS** no Registro.br pelos dois que a Cloudflare indicar.
   A ativação pode levar algumas horas.

### 2. Servidor
Copie a pasta do projeto para o computador/VPS e instale o Node.js.

**Linux (PC ou VPS):**
```bash
sudo useradd -r -s /usr/sbin/nologin totaltransfer
sudo cp -r total-transfer /opt/total-transfer
sudo chown -R totaltransfer: /opt/total-transfer
cd /opt/total-transfer
sudo -u totaltransfer node server.js create-admin admin SuaSenhaForte "Seu Nome"
sudo cp deploy/totaltransfer.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now totaltransfer
```

**Windows (PC da loja):**
1. Copie a pasta para, por exemplo, `C:\TotalTransfer`.
2. Abra o Prompt de Comando nessa pasta e crie o admin:
   `node server.js create-admin admin SuaSenhaForte "Seu Nome"`
3. Para iniciar junto com o Windows: **Agendador de Tarefas → Criar Tarefa** →
   Disparador "Ao iniciar o sistema" → Ação: `C:\TotalTransfer\deploy\iniciar-windows.bat` →
   marque "Executar estando o usuário conectado ou não".
4. Nas opções de energia, desative a suspensão/hibernação do PC.

### 3. Túnel (Cloudflare)
1. No painel da Cloudflare: **Zero Trust → Networks → Tunnels → Create a tunnel** (tipo Cloudflared).
2. Siga as instruções da tela para instalar o `cloudflared` no servidor (Windows ou Linux) — ele
   já fica como serviço iniciando sozinho.
3. Em **Public Hostname**: subdomínio `crm` (ou o que preferir), domínio `seudominio.com.br`,
   Service `HTTP` → `localhost:3000`.

Pronto: acesse `https://crm.seudominio.com.br` — na loja e fora dela.

> Os scripts de `deploy/` já configuram `HOST=127.0.0.1` (o sistema só é acessível pelo túnel)
> e `SECURE_COOKIES=1` (login só por HTTPS). Por isso, com o túnel ativo, **todos acessam pelo
> domínio**, inclusive dentro da loja.

---

## Instalar como app (celular e PC)

O sistema pode ser instalado como app, com ícone na tela inicial e abrindo em tela cheia:
- **Android / PC (Chrome ou Edge):** botão **Instalar app** no quadro do usuário (no celular, o
  ícone ⬇ ao lado do menu ☰) ou na tela de login.
- **iPhone / iPad:** o mesmo botão mostra o passo a passo: Compartilhar → **Adicionar à Tela de
  Início**.

A instalação só aparece quando o sistema é acessado pelo link com `https://` (link fixo ou
temporário) ou por `localhost`. Pelo IP da rede local (`http://192.168...`) não aparece. O app
continua precisando do PC da loja ligado: sem conexão, ele mostra uma tela de aviso.

---

## Backup (importante!)

```bash
node server.js backup /caminho/da/pasta/de/backup
```

Copia o banco e as imagens novas e mantém os 30 backups mais recentes. Agende para rodar
**todo dia**:

- **Linux:** `crontab -e` e adicione
  `0 23 * * * cd /opt/total-transfer && /usr/bin/node server.js backup /var/backups/totaltransfer`
- **Windows:** Agendador de Tarefas → diariamente → `deploy\backup-windows.bat`
  (edite o destino para uma pasta sincronizada com Google Drive/OneDrive).

Mantenha uma cópia **fora do servidor** (nuvem ou pendrive): se o disco morrer, o backup
no mesmo disco vai junto.

**Restaurar:** pare o servidor, substitua `data/totaltransfer.db` pelo arquivo do backup,
copie a pasta `uploads/` do backup para `data/uploads/` e inicie de novo.

Além disso, administradores podem baixar um **Backup JSON** pelo menu do sistema.

---

## Usuários e permissões

Tudo em **Usuários** (menu lateral, só administradores), com duas abas:

- **Setores de acesso**: crie setores (ex.: Atendimento, Produção, Financeiro) e marque os
  módulos de cada um. Alterar um setor vale para todos os usuários dele.
- **Usuários**: cada usuário pertence a um setor e pode receber **módulos extras** individuais.
  Acesso final = módulos do setor + extras.
- **Administrador**: acessa todos os módulos, gerencia usuários e setores, faz backup/restauração
  JSON.
- Mudanças de permissão valem para quem já está logado ao recarregar a página.
- Esqueceu a senha do admin? No servidor: `node server.js create-admin admin NovaSenha`
  (redefine a senha e garante que é administrador).

## Calculadora / Orçamento rápido (módulo 2)

- Um desenho por vez: largura, altura e quantidade (com tamanhos rápidos), foto/miniatura,
  arquivo de produção e nome do desenho.
- Encaixe na bobina considerando **margem**, **espaço X** e **espaço Y**. Com **auto-rotação 90°**
  ligada, testa a arte normal e girada e fica com a que gasta menos metro.
- Mostra valor total, valor por peça, metragem, aproveitamento e uma **prévia em escala** da bobina
  (com a foto da arte em cada posição). Cobrança mínima de 0,5 m.
- Bobina, margem, espaços e auto-rotação ficam salvos no aparelho (painel "Bobina, Produto & Preços").
- Ações: salvar a ordem de pedido, enviar pelo WhatsApp, copiar e **imprimir/PDF A4**.
- **Setores do pedido** (checkbox): o pedido pode passar por vários setores; o primeiro é o
  principal. Com "Criar tarefa" ligado, cada setor marcado ganha sua tarefa.
- Marcando **Aplicação & Injeção Silicone** aparece a **Entrada de Aplicação** (`public/tt-aplicacao.js`):
  foto da peça, status (Aguardando / Em Aplicação / Concluído), quantidade × valor unitário,
  cor, tamanho e a posição marcada no desenho da peça (camiseta, calça/bermuda, boné/manga) com
  medida de referência e observações. O valor da aplicação **soma no total do pedido**.
  Produto com "Inclui aplicação" já marca esse setor. Também dá para marcar/desmarcar setores e
  editar a aplicação na ficha da ordem (módulo 3).

## Fluxo de Caixa (módulo 9)

- Lançamentos de **Entrada** ou **Saída**, **Pago** ou **Pendente**, com categoria, forma de pagamento,
  cliente/fornecedor e observação. Pendente com data já passada aparece como **Vencido**.
- No topo: saldo atual (entradas pagas − saídas pagas), entradas e saídas pagas, a receber e a pagar.
- Gráfico dos últimos 6 meses (só o que foi pago) e gráfico por categoria (segue os filtros).
- Filtros por texto, tipo, status, categoria e período; **CSV** exporta o que está filtrado.
- Os lançamentos ficam no servidor (coleção `cashflow`), sincronizam entre usuários e entram no backup JSON.
- **Automáticos** (etiqueta PEDIDO/ROMANEIO, calculados na hora — não ficam gravados, então não duplicam):
  - cada **ordem de pedido** vira uma entrada no valor do pedido, Pago ou Pendente conforme o pedido.
    Marcar o pedido como pago registra a data (`paidAt`) e o lançamento passa para essa data;
  - cada **romaneio avulso/balcão** vira entrada do valor pago (sinal) e entrada pendente do saldo.
  - Romaneio de pedido não entra de novo (o valor já está no pedido).
  - Para mudar um automático, mude o pedido/romaneio; no caixa, tocar no status de um pedido marca o pedido como pago/pendente.
- **Comprovantes** (📎): foto (reduzida para 1600px) ou PDF (até 10 MB), vários por lançamento.
  No lançamento manual ficam em `proofs`; nos automáticos ficam no próprio pedido/romaneio (`paymentProofs`).
  Os arquivos sobem para `/uploads` ao sincronizar.
- **Recibo** (ícone de recibo na linha, ou botão no lançamento): A4 com 2 vias (cliente/fornecedor e loja),
  valor por extenso, forma e data do pagamento. Entrada = "Recebemos de <cliente>" (com CPF/CNPJ do cadastro);
  Saída = "Recebi(emos) de TOTALSUPRI…", para o fornecedor assinar. Imprime ou "Salvar como PDF".
  Ao salvar uma entrada paga nova, o sistema pergunta se quer gerar o recibo.
- Usuários que não são administradores só veem a aba se o módulo **9. Fluxo de Caixa** estiver
  marcado no setor ou como extra.

### Limitações conhecidas
- A permissão por módulo controla **quais telas** cada usuário vê. Os dados em si
  (pedidos, clientes etc.) são compartilhados por baixo dos panos entre módulos — por exemplo,
  quem acessa "Ordens de Pedido" vê os valores dos pedidos.
- Se duas pessoas editarem **o mesmo registro ao mesmo tempo**, vale a última gravação.
- O sistema depende do servidor: sem conexão, as alterações ficam pendentes (indicador vermelho
  no menu) e são enviadas quando a conexão voltar — não feche a aba enquanto isso.
- Tailwind e ícones são carregados de CDN (precisa de internet nos computadores que acessam).
