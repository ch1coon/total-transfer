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

**PC novo, sem nada instalado:** baixe só o
[INSTALAR.bat](https://raw.githubusercontent.com/ch1coon/total-transfer/main/INSTALAR.bat)
(no navegador: botão direito → "Salvar link como…") e dê dois cliques. Ele instala Git e Node.js,
baixa o sistema em `C:\TotalTransfer`, cria atalhos na área de trabalho e já inicia.

Uso no dia a dia:

1. Dê dois cliques no atalho **Total Transfer - INICIAR** (ou em `INICIAR.bat`). Ele primeiro
   baixa a versão nova do sistema, se houver (sem internet, segue com a versão atual).
2. Na primeira vez ele baixa o Cloudflare Tunnel e pergunta o login e a senha do administrador.
3. O link de acesso (`https://...trycloudflare.com`) aparece na tela, já copiado — é só colar
   no WhatsApp da equipe. Também fica salvo em `LINK-ATUAL.txt`.
4. Para desligar: digite **S** e Enter na janela do INICIAR.

O link **muda toda vez que o sistema é reiniciado**. Para iniciar junto com o Windows: tecla
`Win+R` → `shell:startup` → crie ali um atalho para o `INICIAR.bat`.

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
Se o sistema já estiver rodando, use **`ATUALIZAR.bat`**: ele desliga o sistema, baixa a versão
nova e inicia de novo (o link do túnel muda). Peça para a equipe apertar F5.

> Não edite arquivos direto no PC da loja — faça as mudanças aqui e envie pelo Git.

---

## Colocar no ar com domínio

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

### Limitações conhecidas
- A permissão por módulo controla **quais telas** cada usuário vê. Os dados em si
  (pedidos, clientes etc.) são compartilhados por baixo dos panos entre módulos — por exemplo,
  quem acessa "Ordens de Pedido" vê os valores dos pedidos.
- Se duas pessoas editarem **o mesmo registro ao mesmo tempo**, vale a última gravação.
- O sistema depende do servidor: sem conexão, as alterações ficam pendentes (indicador vermelho
  no menu) e são enviadas quando a conexão voltar — não feche a aba enquanto isso.
- Tailwind e ícones são carregados de CDN (precisa de internet nos computadores que acessam).
