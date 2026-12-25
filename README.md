# ReelScheduler

Aplicação web self-hosted para agendar e publicar vídeos no **YouTube (Shorts e Vídeos)**, **Instagram (Reels)** e **TikTok**, com fila persistente em PostgreSQL, worker dedicado e assistente de textos via **OmniRoute** (API compatível com OpenAI).

---

## 1. Rodar localmente (modo Dry-Run / Mock)

No modo Dry-Run (`ENABLE_MOCK_PUBLISHERS=true`), o worker simula as publicações sem chamar APIs externas.

### Pré-requisitos
- Node.js 20+
- PostgreSQL 16+ (local ou via Docker)
- `ffmpeg` / `ffprobe` instalados no PATH (para extrair duração, resolução e capa)

### Passo a passo
1. Instale as dependências:
   ```bash
   npm install
   ```
2. Crie o `.env` a partir do exemplo:
   ```bash
   cp .env.example .env
   ```
3. Gere e preencha no `.env`:
   - `SESSION_SECRET`: `openssl rand -base64 48`
   - `ENCRYPTION_KEY`: `openssl rand -base64 32` (obrigatório: 32 bytes em base64)
   - `ADMIN_EMAIL` e `ADMIN_PASSWORD`
   - `DATABASE_URL`: ex. `postgresql://reel:reel@localhost:5432/reel`
   - Mantenha `ENABLE_MOCK_PUBLISHERS=true`
4. Aplique as migrations e gere o Prisma Client:
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   ```
5. Inicie a aplicação e o worker em dois terminais:
   ```bash
   npm run dev
   ```
   ```bash
   npm run worker
   ```
6. Acesse `http://localhost:3000`, faça login, adicione contas simuladas em **Contas** e agende um vídeo em **Novo post**.

---

## 2. Deploy no Coolify (Docker Compose)

O repositório já inclui `Dockerfile` multi-stage (com `ffmpeg` instalado) e `docker-compose.yml` com os serviços `db`, `app` e `worker`.

### Passo a passo
1. No Coolify, crie um novo recurso **Docker Compose** apontando para este repositório.
2. Em **Domains** do serviço `app`, configure seu domínio HTTPS (ex.: `https://reels.seudominio.com`, porta interna `3000`).
3. Configure as variáveis de ambiente no Coolify (use `.env.example` como referência):
   - `APP_BASE_URL=https://reels.seudominio.com` (sem barra no final; HTTPS é obrigatório para o Instagram baixar vídeos via `/api/media/public/[token]`)
   - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `ENCRYPTION_KEY`
   - `ENABLE_MOCK_PUBLISHERS=false` (quando for publicar de verdade)
   - `OMNIROUTE_BASE_URL`, `OMNIROUTE_API_KEY`, `OMNIROUTE_MODEL`
   - Credenciais OAuth das redes que for usar
4. **Volumes persistentes**: o `docker-compose.yml` declara `pgdata` (banco) e `uploads` (montado em `/data/uploads` tanto no `app` quanto no `worker`). Não remova esses volumes em redeploys.
5. **Conectar na mesma rede Docker do OmniRoute**:
   - No Coolify, habilite **Connect to Predefined Network** no recurso do ReelScheduler (e no do OmniRoute, caso ainda não esteja) — ou adicione a rede externa compartilhada no `docker-compose.yml`.
   - Com ambos na mesma rede Docker, use o nome do serviço/container em `OMNIROUTE_BASE_URL` (ex.: `http://omniroute:20128/v1`). Se estiverem em redes separadas, use a URL HTTPS pública do OmniRoute.
6. Faça o **Deploy**. O `app` executa `npx prisma migrate deploy` automaticamente na inicialização e expõe `/api/health` como healthcheck.

### Instalar como app
Com o app aberto pelo endereço HTTPS:
- **Android / Chrome / Edge:** botão **Instalar app** no topo, ou menu ⋮ → *Instalar app*.
- **iPhone:** no Safari, Compartilhar → *Adicionar à Tela de Início*.

---

## 3. Credenciais OAuth e URLs de Callback

Substitua `https://reels.seudominio.com` pela sua `APP_BASE_URL`.

| Rede | Variáveis no `.env` | Redirect URI (Callback) |
| --- | --- | --- |
| YouTube | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `https://reels.seudominio.com/api/oauth/youtube/callback` |
| Instagram | `META_APP_ID`, `META_APP_SECRET` | `https://reels.seudominio.com/api/oauth/instagram/callback` |
| TikTok | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | `https://reels.seudominio.com/api/oauth/tiktok/callback` |

### YouTube (Google Cloud Console)
1. Acesse [console.cloud.google.com](https://console.cloud.google.com/) e crie/selecione um projeto.
2. Em **APIs e Serviços > Biblioteca**, ative **YouTube Data API v3**.
3. Em **Tela de permissão OAuth**, configure como *Externo* (em modo Teste, adicione seu e-mail em *Usuários de teste*) e inclua os escopos:
   - `https://www.googleapis.com/auth/youtube.upload`
   - `https://www.googleapis.com/auth/youtube.readonly`
4. Em **Credenciais > Criar credenciais > ID do cliente OAuth** (tipo *Aplicativo da Web*), adicione a Redirect URI acima e copie Client ID e Client Secret.

### Instagram Reels (Meta for Developers)
1. Requisito: conta Instagram **Profissional** (Criador ou Comercial).
2. Acesse [developers.facebook.com](https://developers.facebook.com/), crie um app do tipo **Business** e adicione o produto **Instagram** (*Instagram API with Instagram Login*).
3. Em **Instagram > API setup with Instagram login**, cadastre a Redirect URI acima e solicite/habilite os escopos:
   - `instagram_business_basic`
   - `instagram_business_content_publish`
   - `instagram_business_manage_comments` (para responder comentários)
   - Se usa `META_CONFIG_ID` (login pelo Facebook), inclua na configuração `instagram_manage_comments` e `pages_read_engagement`.
4. Copie o **Instagram App ID** (`META_APP_ID`) e o **Instagram App Secret** (`META_APP_SECRET`).
5. **Importante:** o `APP_BASE_URL` precisa estar acessível em HTTPS público para que os servidores da Meta baixem o vídeo pela URL temporária assinada.

### TikTok (TikTok for Developers)
1. Acesse [developers.tiktok.com](https://developers.tiktok.com/) e crie um app.
2. Adicione os produtos **Login Kit** e **Content Posting API**.
3. Cadastre a Redirect URI acima e habilite os escopos:
   - `user.info.basic`
   - `video.upload` (modo **Inbox / Rascunho** — funciona sem App Review)
   - `video.publish` (modo **Direct Post** — requer aprovação do App Review)
4. Copie **Client Key** (`TIKTOK_CLIENT_KEY`) e **Client Secret** (`TIKTOK_CLIENT_SECRET`).

---

## 4. Integração com outros serviços (twitch-shorts)

Com `INTEGRATION_TOKEN` definido (mínimo de 32 caracteres; gere com `openssl rand -hex 32`), outro serviço pode agendar e publicar enviando `Authorization: Bearer <token>`. Sem a variável, a integração fica desligada.

O token só libera: listar contas, enviar mídia e criar, ver, editar, cancelar ou repetir posts. Configurações e conexão de contas continuam exigindo login.

No **twitch-shorts**, coloque o mesmo valor em `POSTAAI_TOKEN` e o endereço deste app em `POSTAAI_URL` (no mesmo servidor: `http://host.docker.internal:3000`).

**Perfis:** o painel suporta vários perfis (troca pelo seletor no topo, como no Instagram); cada um tem suas próprias redes e posts. Na integração, envie `X-Workspace-Id: <id>` (liste os ids em `GET /api/workspaces`) para restringir contas/posts a um perfil. Sem o header o comportamento antigo é mantido: `GET /api/accounts` devolve todas as contas (com `workspaceId`) e o post é criado no perfil das contas de destino — que precisam ser todas do mesmo perfil.

---

## 5. Responder comentários do Instagram com IA

Na aba **Comentários**. Vem desligado; ligue ali mesmo.

- A cada 2 horas o worker busca comentários novos (até 7 dias) nos 25 posts mais recentes. A IA do OmniRoute separa em elogio, pergunta, sério ou spam e sugere a resposta.
- Nada é enviado sem aprovação, a não ser que você ligue **Responder elogios sozinho**. Perguntas sempre esperam aprovação; sérios ficam sem sugestão; spam é ignorado.
- As respostas aprovadas entram em uma fila e saem uma de cada vez, com 5 minutos entre elas. Os dois intervalos são configuráveis.
- Em **Sobre o canal e os jogos**, escreva o jogo, a versão, os mods e respostas para dúvidas comuns: a IA consulta isso antes de responder. Quando não tem certeza, ela deixa em branco para você.
- **Gerar de novo** refaz uma sugestão; dá para passar uma dica com a informação certa e a IA escreve a resposta.
- Comentários que você já respondeu pelo app do Instagram são pulados.

Precisa da permissão de comentários (seção 3) **antes** de reconectar a conta em **Contas**.

---

## 6. Scripts úteis

```bash
npm run dev       # servidor Next.js em desenvolvimento
npm run build     # build de produção
npm run worker    # worker de agendamento/publicação
npm test          # testes unitários (Vitest)
```
