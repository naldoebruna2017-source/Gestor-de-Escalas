# Gestor de Escalas CLT

Sistema web para gerenciar as escalas de trabalho de um bar: funcionários, turnos, folgas e ausências,
com rascunho e publicação independentes e histórico completo de alterações. Substitui a planilha
Google Sheets usada hoje.

> **Status:** Fase 1 (fundação) concluída. Veja [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md).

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
5. **Regenerar os tipos** após qualquer migration: `npm run db:types` (requer `supabase link`).

## Deploy na Vercel

1. Importe o repositório do GitHub na Vercel (o framework Vite é detectado; `vercel.json` já define
   build, rewrites de SPA e cabeçalhos de segurança).
2. Em _Settings → Environment Variables_ defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`
   para _Production_ e _Preview_.
3. Atualize a `Site URL` do Supabase Auth com o domínio da Vercel.

## Scripts

| Comando            | Descrição                                                                            |
| ------------------ | ------------------------------------------------------------------------------------ |
| `npm run dev`      | Servidor de desenvolvimento                                                          |
| `npm run build`    | Typecheck + build de produção (`dist/`)                                              |
| `npm run check`    | Typecheck, lint, testes e build (o mesmo que a CI)                                   |
| `npm test`         | Testes unitários e de componentes (Vitest)                                           |
| `npm run test:db`  | Aplica as migrations em um PostgreSQL temporário e roda os testes de RLS/integridade |
| `npm run lint`     | oxlint                                                                               |
| `npm run format`   | Prettier                                                                             |
| `npm run db:types` | Regenera `src/types/database.types.ts` a partir do projeto vinculado                 |
| `npm run db:push`  | Aplica migrations pendentes no projeto vinculado                                     |

## Documentação

- [ARCHITECTURE.md](./ARCHITECTURE.md) — organização do código, decisões e fluxo de dados
- [DATABASE.md](./DATABASE.md) — modelo de dados, regras de integridade, RLS e auditoria
- [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md) — fases, entregas e pendências
