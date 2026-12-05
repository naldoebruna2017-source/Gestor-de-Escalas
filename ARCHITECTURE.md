# Arquitetura

## Visão geral

SPA (React + Vite) hospedada na Vercel que fala **diretamente** com o Supabase usando a chave
pública. Não há backend próprio: a autorização é garantida no banco por **privilégios de tabela +
Row Level Security + triggers**. Operações que exigem atomicidade ou privilégio elevado (ex.:
publicar uma escala) serão funções PostgreSQL `SECURITY DEFINER` chamadas via RPC.

```
Navegador (React)
  │  supabase-js (publishable key + JWT do usuário)
  ▼
Supabase API (PostgREST / Auth)
  │  role "authenticated" + claims do JWT
  ▼
PostgreSQL ── GRANTs ── RLS (private.is_staff / is_admin / current_employee_id)
          └── triggers (validação, timestamps, auditoria)
```

A interface esconde o que o usuário não pode fazer, mas **nunca** é a barreira de segurança: um
usuário que chame a API diretamente encontra as mesmas restrições.

## Estrutura de pastas

```
src/
  app/            Composição: App, providers, router, guards de rota
  components/
    ui/           Componentes shadcn/ui (código-fonte local, estilo new-york v4)
    common/       Componentes compartilhados do app (PageHeader, avisos, loaders)
  layouts/        AppLayout, sidebar, menu do usuário, definição da navegação
  features/       Uma pasta por domínio; cada uma contém páginas, componentes e hooks próprios
    auth/         Sessão, login, definição/recuperação de senha, guards (RequireAuth / RequireRole)
    dashboard/    Dashboard (dados de demonstração na Fase 1 — demo-data.ts)
    employees/    Cadastro de funcionários (página, formulário, queries)
    shifts/       Modelos de turno (página, formulário, métricas)
    organization/ Setores e cargos (usados por funcionários e turnos)
    users/        Gestão de acessos (admin) via Edge Function
    settings/     Configurações em abas (estabelecimento, organização, usuários)
    schedules/    Escala semanal: grade, editor, copiar, publicar, histórico, alertas
    absences/     Folgas e ausências: lista, formulário com comprovante, aprovação
    my-schedule/  Escala publicada do funcionário
    notifications/ Sino de notificações (cabeçalho): tempo real, som/aviso e ativação do push
    reports/      Relatórios por período (tabela, gráfico, CSV, impressão)
    schedule-import/ Importação de planilhas: leitura (.xlsx/.csv), layouts grade/lista, associação, pré-visualização
  hooks/          Hooks genéricos (media query, estado persistido de UI)
  lib/            Infra: validação de env, cliente Supabase, QueryClient, cn()
  services/       Acesso a dados (única camada que chama o Supabase)
  schemas/        Schemas Zod (formulários e validação de entrada)
  types/          database.types.ts (formato do `supabase gen types`) e tipos de domínio
  utils/          Funções puras: datas/horários (fuso, jornadas noturnas), metadados da escala
supabase/
  config.jsonc    Configuração do Supabase CLI (ambiente local)
  functions/      Edge Functions (Deno): admin-users, sheet-download e push-dispatch — handler.ts (lógica testável) + index.ts (runtime)
  templates/      Templates de email do Auth (convite e recuperação)
  migrations/     Migrations SQL versionadas (fonte da verdade do schema)
  seed.sql        Seed local — sem dados fictícios
tests/
  unit/ components/   Vitest + Testing Library
  database/           Stub mínimo do Supabase + suíte SQL de segurança/integridade
scripts/test-db.sh    Sobe um PostgreSQL temporário, aplica migrations e roda tests/database
```

### Padrões de implementação

- **Consultas:** cada feature expõe hooks em `queries.ts` (`useQuery`/`useAppMutation`), com chaves
  centralizadas em `lib/query-keys.ts` e invalidação das chaves dependentes (ex.: renomear um setor
  invalida funcionários e turnos, que exibem o nome embutido).
- **Mutações:** `useAppMutation` padroniza toast de sucesso, invalidação e toast de erro. Formulários
  desligam o toast de erro e mostram a mensagem dentro do diálogo, que permanece aberto.
- **Erros:** `lib/errors.ts` traduz SQLSTATE e nomes de constraints para português; mensagens dos
  triggers (já em português) são repassadas; mensagens internas desconhecidas nunca são exibidas.
- **Formulários:** React Hook Form + Zod com tipos de entrada/saída distintos (`z.input`/`z.output`): o
  formulário trabalha com texto (`DD/MM/AAAA`, `HH:MM`) e o schema entrega o formato do banco.
- **Datas e horas digitadas** usam máscaras próprias (`DateInput`, `TimeInput`, `DurationInput`) em vez
  de `<input type="date|time">`, cujo formato varia com o idioma do dispositivo (ex.: AM/PM).
- **Listas:** `DataTable` (ordenação com `Intl.Collator` pt-BR, vazios ao final, `aria-sort`, versão em
  cartões no celular) + `SearchInput` com busca sem acentos; arquivamento sempre com `ConfirmDialog`.
- **Regras da CLT** (`utils/schedule-rules.ts`): funções puras que agrupam lançamentos do mesmo dia em
  jornadas (o tempo entre partes conta como intervalo) e geram avisos — descanso entre jornadas
  (art. 66, incluindo o dia anterior ao período), limite diário (art. 59), intervalo mínimo (art. 71:
  15 min acima de 4h e 1h acima de 6h, de trabalho efetivo), intervalo fracionado acima de 2h, carga
  contratual semanal e descanso semanal (art. 67). São avisos: não bloqueiam a publicação.
- **Dashboard** (`features/dashboard/dashboard-model.ts`): indicadores calculados por função pura a
  partir das consultas já existentes (funcionários, período e lançamentos da semana, ausências).
- **Ausência × escala:** ausências aprovadas aparecem na grade como marcador somente leitura e geram o
  aviso `absence_conflict` quando há trabalho lançado no mesmo dia.
- **Leitura paginada** (`lib/pagination.ts`): a API do Supabase devolve no máximo 1000 linhas por
  requisição. Consultas que podem passar disso (relatórios) leem todas as páginas com ordenação
  determinística (`order(work_date, id)` + `offset/limit`); sem isso o resultado seria truncado em
  silêncio.
- **Relatórios** (`utils/report.ts`): função pura. Regras diárias e de descanso são avaliadas no
  período inteiro; regras semanais (contrato, descanso semanal) apenas em semanas completas. O
  contrato é proporcional aos dias do período em que o funcionário estava contratado.
- **CSV** (`utils/csv.ts`): `;`, vírgula decimal e BOM UTF-8 (Excel pt-BR); textos iniciados por
  `= + - @` são neutralizados (proteção contra CSV injection).
- **Estado de diálogos:** conteúdo com estado próprio é montado a cada abertura (sem `setState` em
  efeitos), garantindo formulários limpos.

### Regras de dependência

- `features/*` podem importar `components`, `hooks`, `lib`, `services`, `schemas`, `types`, `utils`.
- `services/*` são a **única** camada que usa `getSupabase()`; componentes consomem services por
  meio de hooks do TanStack Query.
- `utils/*` são puros (sem React, sem rede) e cobertos por testes unitários.
- `components/ui/*` não conhecem o domínio.

## Decisões

| Tema                  | Decisão                                                                                | Motivo                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Roteamento            | React Router 7 (`createBrowserRouter`), páginas com `lazy()`                           | Code splitting por rota (Recharts só carrega no dashboard)                                                                 |
| Estado de servidor    | TanStack Query; sem store global                                                       | Cache, revalidação e estados de carregamento padronizados                                                                  |
| Sessão                | `AuthProvider` escuta `onAuthStateChange`; perfil buscado via Query                    | Papel vem do banco (`profiles.role`), nunca do JWT ou metadados do cliente                                                 |
| Autorização na UI     | `RequireAuth`, `RequireRole`, navegação filtrada por papel                             | Conveniência visual; a garantia real é a RLS                                                                               |
| Variáveis de ambiente | Validadas com Zod na inicialização; chaves secretas são rejeitadas                     | Falha explícita em vez de tela em branco; evita vazar `service_role`                                                       |
| Datas                 | `date-fns` + `@date-fns/tz`; datas de calendário como `YYYY-MM-DD`                     | Evita deslocamentos de fuso; regras de jornada noturna espelham o SQL                                                      |
| Tema                  | Somente escuro; tokens CSS em `src/index.css` (`--success`, `--day-off`, `--special`…) | Identidade visual pedida; cores de domínio centralizadas                                                                   |
| shadcn/ui             | Componentes versionados no repositório (`components.json` configurado)                 | O registro `ui.shadcn.com` estava inacessível no ambiente de criação; o CLI funciona normalmente para novos componentes    |
| Lint/format           | oxlint + Prettier (com ordenação de classes Tailwind)                                  | Padrão do template Vite atual; rápido                                                                                      |
| Gestão de contas      | Edge Function `admin-users` com lógica injetável e testada                             | `service_role` só no servidor; autorização revalidada no banco a cada chamada                                              |
| Senha sem SMTP        | Criação com senha temporária + `must_change_password`                                  | O SMTP padrão do Supabase só envia para a equipe do projeto                                                                |
| Links de email        | `token_hash` + `verifyOtp` em `/definir-senha`                                         | Compatível com PKCE; o token é removido da URL após o uso                                                                  |
| Alertas da CLT        | Calculados no cliente, como avisos                                                     | Resposta imediata na grade; casos excepcionais (acordos) continuam possíveis                                               |
| Copiar semana         | RPC com inserção linha a linha                                                         | Conflitos pontuais não impedem a cópia do restante e são reportados                                                        |
| Rascunho × publicação | Tabelas separadas (`schedule_entries` × `published_schedule_entries`)                  | Funcionários nunca veem rascunhos; editar não altera o que já foi publicado                                                |
| Importar planilha     | Leitura e pré-visualização no navegador; gravação pela RPC `import_schedule_entries`   | Validação dupla (cliente e banco), tudo ou nada, só no rascunho; o link do Google é baixado pela Edge Function (CORS/SSRF) |

## Papéis

| Papel      | Pode                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------- |
| `admin`    | Tudo, inclusive alterar papéis, desativar usuários, configurações do negócio e exclusões físicas                |
| `manager`  | Operação diária: funcionários, cargos, turnos, períodos, escalas, ausências, notificações, leitura da auditoria |
| `employee` | Ler o próprio perfil/cadastro, a própria escala **publicada**, as próprias ausências e notificações             |

## Segurança

- Nenhuma chave secreta no frontend; `.env*` fora do git (exceto `.env.example`).
- Senhas gerenciadas exclusivamente pelo Supabase Auth; cadastro público desativado.
- Login com redirecionamento apenas para caminhos internos (sem _open redirect_).
- Cabeçalhos HTTP de segurança e `noindex` configurados (`vercel.json`, `index.html`).
- Detalhes de banco/RLS em [DATABASE.md](./DATABASE.md).

## Testes

- **Unitários/componentes** (`npm test`, 246 testes): datas/jornadas, máscaras, busca, gerador de
  senha, schemas, tradução de erros, serviços, Edge Functions (autenticação, autorização, validação,
  rollback, links aceitos/recusados, redirecionamentos, limite de tamanho), regras da CLT, semanas,
  histórico, tabela, confirmação, formulários, editor de lançamento, página de escalas, fluxos de
  senha, guards, tela de usuários e importação de planilhas (células, layouts, .xlsx real,
  pré-visualização e diálogo completo).
- **Edge Functions** (`npm run functions:check`): `deno check` contra o SDK real.
- **Banco** (`npm run test:db`, 164 verificações): RLS por papel, escalonamento de privilégio,
  sobreposição de turnos, jornadas noturnas, auditoria, integridade dos cadastros, cópia, publicação
  versionada, histórico e importação (permissões, modos, criação de semanas, rollback). Roda na CI.
