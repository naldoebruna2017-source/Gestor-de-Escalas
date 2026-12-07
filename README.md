# Tokyo Escalas

Sistema web para gerenciar as escalas de trabalho de um bar: funcionários, turnos, folgas e ausências,
com rascunho e publicação independentes e histórico completo de alterações. Substitui a planilha
Google Sheets usada hoje.

> **Status:** Fase 5 (relatórios) e importação de planilhas concluídas. Banco e Edge Functions publicados no projeto Supabase
> `gestor-escalas` (São Paulo). Veja [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md).

## Stack

| Camada          | Tecnologias                                                              |
| --------------- | ------------------------------------------------------------------------ |
| Frontend        | React 19, TypeScript (strict), Vite 8, Tailwind CSS 4, shadcn/ui (Radix) |
| Dados e forms   | TanStack Query, React Hook Form, Zod                                     |
| Gráficos/ícones | Recharts, Lucide React                                                   |
| Backend         | Supabase (PostgreSQL, Auth, Row Level Security)                          |
| Infra           | GitHub (CI), Vercel (hospedagem)                                         |
| Testes          | Vitest + Testing Library; suíte SQL de segurança em PostgreSQL real      |

Convenções: português brasileiro, fuso `America/Sao_Paulo`, datas `DD/MM/AAAA`, horários 24h.

## Requisitos

- Node.js 22+ e npm
- Um projeto Supabase (gratuito serve)
- Opcional: [Supabase CLI](https://supabase.com/docs/guides/local-development) (já incluso como
  dependência de desenvolvimento — use via `npx supabase`) e binários do PostgreSQL para `npm run test:db`

## Repositório

`https://github.com/naldoebruna2017-source/gestor-de-escalas` — a branch `main` é a de produção;
novas fases são desenvolvidas em branches próprias (`fase-N-...`).

## Primeiros passos

```bash
npm install
cp .env.example .env.local   # preencha com os dados do seu projeto Supabase
npm run dev                  # http://localhost:5173
```

Sem as variáveis de ambiente o app abre uma tela de **Configuração necessária** em vez de falhar.

### Variáveis de ambiente

| Variável                        | Onde obter                                                                        |
| ------------------------------- | --------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | Supabase → Project Settings → API → Project URL                                   |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys → _publishable key_ (ou _anon key_ legada) |

Tudo que começa com `VITE_` é enviado ao navegador. **Nunca** use a `service_role`/_secret key_: o app
recusa chaves secretas na inicialização.

## Configuração do Supabase

1. **Aplicar as migrations** (`supabase/migrations`):
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```
   Alternativa: colar os arquivos, em ordem, no SQL Editor do painel.
2. **Auth → Sign In / Providers:** manter apenas Email; **desativar "Allow new users to sign up"**
   (as contas são criadas pelo administrador). Recomendado: senha mínima de 10 caracteres com
   letras maiúsculas, minúsculas e dígitos.
3. **Auth → URL Configuration:** `Site URL` = URL de produção da Vercel; adicionar
   `http://localhost:5173` em _Redirect URLs_.
4. **Criar o primeiro administrador:** Authentication → Users → _Add user_. Depois, no SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = '<email-do-administrador>';
   ```
   Todo usuário novo nasce como `employee`; papéis só podem ser alterados por um administrador.
5. **Publicar a Edge Function de usuários** (convites e senhas temporárias — usa a `service_role`
   apenas no servidor; as variáveis `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` são injetadas pelo
   próprio Supabase):
   ```bash
   npm run functions:deploy
   # opcional: restringir CORS ao domínio do app
   npx supabase secrets set ALLOWED_ORIGINS=https://<seu-app>.vercel.app
   ```
   O mesmo comando publica a `sheet-download` (importação por link do Google Sheets). Ela **não**
   usa a `service_role`: lê o papel do chamador com o próprio token dele e só baixa planilhas do
   Google (o endereço é montado a partir do identificador da planilha, nunca o recebido).
   E publica a `push-dispatch` (notificações no celular), que precisa das chaves VAPID:
   ```bash
   npx web-push generate-vapid-keys
   npx supabase secrets set VAPID_PUBLIC_KEY=<pública> VAPID_PRIVATE_KEY=<privada> \
     VAPID_SUBJECT=https://<seu-app>.vercel.app
   ```
   A chave **pública** também vai para o frontend em `VITE_VAPID_PUBLIC_KEY`; a privada nunca.
6. **Templates de email** (Authentication → Emails): substitua o corpo de _Invite user_ e
   _Reset password_ pelo conteúdo de `supabase/templates/invite.html` e `recovery.html`. Eles levam a
   `/definir-senha?token_hash=…`, fluxo compatível com o login PKCE do app.
7. **SMTP próprio** (Authentication → Emails → SMTP Settings): o serviço de email padrão do Supabase só
   entrega para membros da equipe do projeto e tem limite baixo. Sem SMTP configurado, crie os acessos
   com **senha temporária** (o usuário é obrigado a trocá-la no primeiro login).
8. **Regenerar os tipos** após qualquer migration: `npm run db:types` (requer `supabase link`).

## Deploy na Vercel

1. Importe o repositório do GitHub na Vercel (o framework Vite é detectado; `vercel.json` já define
   build, rewrites de SPA e cabeçalhos de segurança).
2. Em _Settings → Environment Variables_ defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`
   para _Production_ e _Preview_ (e, para o push no celular, `VITE_VAPID_PUBLIC_KEY`).
3. Atualize a `Site URL` do Supabase Auth com o domínio da Vercel.

**Produção atual:** <https://tokyo-escalas.vercel.app> (o endereço antigo <https://gestor-de-escalas-five.vercel.app> continua respondendo) — projeto `gestor-de-escalas` na Vercel,
ligado à branch `main` (cada push na `main` publica em produção; outras branches geram _previews_).

## Scripts

| Comando                    | Descrição                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`              | Servidor de desenvolvimento                                                          |
| `npm run build`            | Typecheck + build de produção (`dist/`)                                              |
| `npm run check`            | Typecheck, lint, testes, checagem da Edge Function e build (o mesmo que a CI)        |
| `npm test`                 | Testes unitários e de componentes (Vitest)                                           |
| `npm run test:db`          | Aplica as migrations em um PostgreSQL temporário e roda os testes de RLS/integridade |
| `npm run lint`             | oxlint                                                                               |
| `npm run format`           | Prettier                                                                             |
| `npm run db:types`         | Regenera `src/types/database.types.ts` a partir do projeto vinculado                 |
| `npm run db:push`          | Aplica migrations pendentes no projeto vinculado                                     |
| `npm run functions:check`  | Verifica os tipos das Edge Functions com Deno                                        |
| `npm run functions:deploy` | Publica as Edge Functions `admin-users`, `sheet-download` e `push-dispatch`          |

## Documentação

- [ARCHITECTURE.md](./ARCHITECTURE.md) — organização do código, decisões e fluxo de dados
- [DATABASE.md](./DATABASE.md) — modelo de dados, regras de integridade, RLS e auditoria
- [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md) — fases, entregas e pendências

## Funcionalidades disponíveis

| Módulo             | Situação                                                                                                                                                                                                                                                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação       | Login, "Esqueci minha senha", convite por email, senha temporária com troca obrigatória, alterar senha                                                                                                                                                                                                                                                                |
| Funcionários       | Cadastro completo, busca sem acentos, filtros, arquivar/restaurar, vínculo com login                                                                                                                                                                                                                                                                                  |
| Turnos             | Modelos com duração bruta/líquida, horas noturnas, virada da meia-noite, horário especial                                                                                                                                                                                                                                                                             |
| Configurações      | Estabelecimento e limites da CLT (admin), setores e cargos, usuários e papéis (admin)                                                                                                                                                                                                                                                                                 |
| Escalas            | Grade semanal funcionário × dia (lista por dia no celular), modelos de turno, jornadas noturnas e fracionadas, "aplicar também em" outros dias, lançamento em massa (vários funcionários × dias), escala individual da semana (clique no nome), copiar semana anterior, rascunho × publicação versionada com notificação, alertas da CLT, totais semanais e histórico |
| Folgas e ausências | Registro por período, aprovação/recusa/cancelamento (revisão registrada pelo banco), comprovante em PDF/imagem (Storage privado), filtros, reflexo na grade da escala e notificação ao funcionário                                                                                                                                                                    |
| Minha escala       | Escala publicada da semana para o funcionário, totais, ausências e notificações (sino no cabeçalho)                                                                                                                                                                                                                                                                   |
| Dashboard          | Indicadores reais: ativos, escalados e ausentes hoje, horas da semana × contrato, horas por dia, escala de hoje, próximas ausências e pendências                                                                                                                                                                                                                      |
| Relatórios         | Por período (até 92 dias), escala publicada ou rascunho, por setor: dias e horas trabalhadas, contrato proporcional e saldo, horas noturnas, domingos, dias acima da jornada, ausências por tipo e alertas da CLT; gráfico, exportação CSV (Excel pt-BR) e impressão/PDF                                                                                              |
| Importar planilha  | Em Escalas → "Importar planilha" (gestão): arquivo .xlsx/.csv ou link do Google Sheets, formato grade (funcionários × datas) ou lista (modelo para download), associação de nomes aos funcionários, pré-visualização com conflitos e alertas da CLT, substituir ou só preencher dias vazios; grava no rascunho                                                        |
