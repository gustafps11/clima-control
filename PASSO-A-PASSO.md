# ClimaControl HVAC — Guia Completo Passo a Passo (Instalação, Banco HTTPS e Execução)

Este pacote contém o ecossistema completo **ClimaControl** dividido em **duas aplicações** conectadas exclusivamente via **HTTPS** ao mesmo banco de dados **PostgreSQL (Supabase)** com isolamento multiempresa (**Row Level Security / RLS**):

1. **`desktop-admin/` (Aplicação 1 — App Desktop Super Admin):** Executado no computador do dono do sistema (Electron + React/TypeScript) para cadastrar empresas, fazer upload de logos via HTTPS Storage, personalizar o ambiente mobile de cada empresa, gerenciar usuários e monitorar o diagnóstico HTTPS.
2. **`mobile-app/` (Aplicação 2 — App Mobile Operacional PWA):** Executado no celular (Android, iOS ou navegador mobile) pelos gestores e técnicos de campo das empresas cadastradas, com identificação automática da empresa, cadastro de clientes com GPS/Maps/Waze, agenda com controle rápido **Feito / Não Feito** e **Overview Financeiro**.
3. **`supabase/schema_rls_seed.sql`:** Script completo de banco de dados, políticas RLS, bucket HTTPS e dados de teste.
4. **`shared/`:** Tipos TypeScript, cliente Supabase com validação estrita HTTPS e componente SVG oficial da marca **ClimaControl**.

---

## Passo 1: Pré-requisitos no seu Computador

Antes de iniciar, certifique-se de ter instalado:
- **Node.js (versão 20 LTS ou superior):** [https://nodejs.org](https://nodejs.org)
- **Conta no Supabase (gratuita):** [https://supabase.com](https://supabase.com)
- **Editor de código (opcional):** VS Code

Para conferir se o Node.js está instalado, abra o terminal (Prompt de Comando, PowerShell ou Terminal do macOS/Linux) e digite:
```bash
node -v
npm -v
```

---

## Passo 2: Configurar o Banco de Dados PostgreSQL e Storage HTTPS no Supabase

1. Acesse [https://supabase.com](https://supabase.com), faça login e clique em **"New Project"**.
2. Escolha um nome (ex.: `climacontrol-hvac`), defina uma senha forte para o banco de dados, selecione a região mais próxima (ex.: `South America (São Paulo)`) e clique em **"Create new project"**.
3. Aguarde cerca de 1 a 2 minutos até o projeto ficar ativo.
4. No menu lateral esquerdo do Supabase, clique em **SQL Editor** (ícone `>_`) e depois em **"New query"**.
5. Abra o arquivo **`supabase/schema_rls_seed.sql`** deste pacote, copie **todo o conteúdo** e cole no editor SQL do Supabase.
6. Clique no botão **"Run"** (ou pressione `Ctrl + Enter` / `Cmd + Enter`).
   - *O que esse script faz automaticamente:*
     - Cria as tabelas `empresas`, `configuracoes_ambiente`, `usuarios`, `clientes`, `servicos` e `logs_sincronizacao`.
     - Ativa o **Row Level Security (RLS)** em todas as tabelas, garantindo que nenhuma empresa veja dados de outra.
     - Cria o bucket público **`logos-empresas`** no Supabase Storage protegido por **HTTPS**.
     - Habilita o **Supabase Realtime** para atualização instantânea do botão **Feito / Não Feito**.
     - Insere **1 Super Admin**, **2 empresas fictícias**, **4 usuários** (gestores e técnicos), **4 clientes com endereços/GPS** e **5 serviços agendados**.
7. Agora, pegue as credenciais HTTPS do projeto:
   - No menu lateral esquerdo do Supabase, clique em **Project Settings** (ícone de engrenagem) → **API**.
   - Copie a **Project URL** (deve começar obrigatoriamente com `https://...supabase.co`).
   - Copie a chave **`anon` / `public`** (em *Project API keys*).

---

## Passo 3: Configurar as Variáveis de Ambiente (`.env`)

Você deve configurar a URL HTTPS e a chave pública nas **duas** aplicações:

### 3.1. App Desktop (`desktop-admin/.env`)
Dentro da pasta `desktop-admin/`, crie um arquivo chamado `.env` (copiando o `.env.example`) com o conteúdo:
```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_ANON_PUBLICA_AQUI
```

### 3.2. App Mobile (`mobile-app/.env`)
Dentro da pasta `mobile-app/`, crie um arquivo chamado `.env` (copiando o `.env.example`) com o mesmo conteúdo:
```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_ANON_PUBLICA_AQUI
```

> **Importante:** Por segurança, o arquivo `shared/supabaseClient.ts` valida automaticamente se `VITE_SUPABASE_URL` começa com `https://` e bloqueia qualquer tentativa de conexão insegura.

---

## Passo 4: Instalar e Rodar a Aplicação 1 — App Desktop Super Admin

Abra um terminal na pasta **`desktop-admin`** e execute:

```bash
cd desktop-admin
npm install
npm run dev
```

Isso iniciará o servidor local e abrirá automaticamente a **janela Desktop do Super Admin** (via Electron).

### Como testar o App Desktop:
1. Na tela de login restrito, entre com:
   - **E-mail:** `admin@climacontrol.com.br`
   - **Senha:** `Senha@123`
2. **Empresas & Ambientes:**
   - Veja as duas empresas já cadastradas (*Polaris Climatização Ltda* e *Ártico Refrigeração & HVAC*).
   - Clique em **"Editar & Logo"** para enviar uma imagem PNG/SVG/WebP — o upload é feito diretamente via **HTTPS** para o Supabase Storage e exibe pré-visualização imediata.
   - Clique em **"Ambiente Mobile"** para ativar/desativar módulos (Financeiro detalhado, Agenda avançada, Campos extras de aparelho), escolher o tom de azul e visualizar em tempo real como o cabeçalho aparecerá no celular daquela empresa.
3. **Usuários por Empresa:**
   - Crie novos técnicos ou gestores vinculados a qualquer empresa cadastrada, ou ative/desative acessos existentes.
4. **SQL / Diagnóstico Rápido:**
   - Acompanhe o status da conexão TLS/HTTPS, a latência em milissegundos e os logs de sincronização das empresas.

---

## Passo 5: Instalar e Rodar a Aplicação 2 — App Mobile Operacional (PWA)

Abra um **segundo terminal** na pasta **`mobile-app`** e execute:

```bash
cd mobile-app
npm install
npm run dev
```

O terminal exibirá um endereço local (ex.: `http://localhost:5174` e o IP da sua rede Wi-Fi, ex.: `http://192.168.0.15:5174`).

### Como testar no Computador ou Celular:
1. **No navegador do computador:** Abra `http://localhost:5174` e ative o modo responsivo (F12 → ícone de celular) para visualizar a interface mobile-first em branco e azul.
2. **No celular (Android / iOS) na mesma rede Wi-Fi:**
   - Rode `npm run dev -- --host` dentro de `mobile-app`.
   - Acesse o endereço IP exibido no navegador do celular (Chrome no Android ou Safari no iOS).
   - Toque em **"Adicionar à Tela Inicial"** (ou *Instalar Aplicativo*) para instalar o **ClimaControl** como aplicativo nativo PWA com ícone e tela cheia.
3. **Testando o Isolamento Multiempresa (RLS):**
   - Faça login com `lucas@polarisclima.com.br` (senha `Senha@123`). Observe no topo o nome **Polaris Climatização Ltda** (e a logo, caso tenha enviado no Desktop Admin), além dos clientes e serviços exclusivos da Polaris.
   - Saia e faça login com `rafael@articohvac.com.br` (senha `Senha@123`). Observe que o cabeçalho muda automaticamente para **Ártico Refrigeração & HVAC** e exibe apenas os dados da Ártico.
4. **Testando Operação em Campo:**
   - **Agenda:** Alterne o botão **NÃO FEITO / FEITO** em qualquer serviço e veja a atualização imediata no banco via HTTPS e o reflexo automático na aba **Financeiro**.
   - **Clientes & GPS:** Cadastre um novo cliente usando busca automática de CEP via HTTPS e captura de GPS, ou clique em **"Abrir no Maps"** / **"Abrir no Waze"** para iniciar a rota.
   - **Financeiro:** Filtre por *Hoje*, *Semana*, *Mês* ou *Personalizado* para conferir **Renda Realizada**, **Valor Pendente** e **Previsão Total**.

---

## Passo 6: Credenciais de Teste Iniciais (Seed SQL)

| Aplicação | Perfil | E-mail | Senha | Empresa Vinculada |
| :--- | :--- | :--- | :--- | :--- |
| **App Desktop** | Super Admin | `admin@climacontrol.com.br` | `Senha@123` | Acesso Master Global |
| **App Mobile** | Gestor | `carlos@polarisclima.com.br` | `Senha@123` | Polaris Climatização Ltda |
| **App Mobile** | Técnico | `lucas@polarisclima.com.br` | `Senha@123` | Polaris Climatização Ltda |
| **App Mobile** | Gestor | `fernanda@articohvac.com.br` | `Senha@123` | Ártico Refrigeração & HVAC |
| **App Mobile** | Técnico | `rafael@articohvac.com.br` | `Senha@123` | Ártico Refrigeração & HVAC |

---

## Passo 7: Empacotamento e Publicação em Produção (HTTPS)

### 7.1. Gerar Instalador Desktop (Windows `.exe` ou macOS `.dmg`)
Na pasta `desktop-admin/`:
```bash
npm run build
npm run package
```
O instalador será gerado na pasta `desktop-admin/release/` pronto para rodar localmente no computador do Super Administrador.

### 7.2. Publicar o App Mobile com HTTPS Gratuito
1. Gere os arquivos otimizados de produção:
   ```bash
   cd mobile-app
   npm run build
   ```
2. Publique a pasta `mobile-app/dist/` em qualquer hospedagem com certificado SSL/HTTPS automático (como **Vercel**, **Netlify** ou **Cloudflare Pages**), lembrando de cadastrar as mesmas variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no painel da hospedagem.
3. No painel do Supabase (**Authentication → URL Configuration**), adicione a URL `https://...` publicada do App Mobile em **Site URL** e **Redirect URLs**.
