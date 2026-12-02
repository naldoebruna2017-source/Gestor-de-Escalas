# Plano de desenvolvimento

Desenvolvimento em fases curtas. Ao fim de cada fase: build, testes (frontend e banco), correções,
atualização da documentação e relatório. A fase seguinte só começa com autorização.

## Fase 1 — Fundação ✅ concluída

- [x] Projeto React 19 + TypeScript strict + Vite 8, alias `@/`
- [x] Tailwind CSS 4 + shadcn/ui (Radix), tema escuro grafite com tokens de domínio
- [x] Layout principal, sidebar responsiva (fixa/recolhível no desktop, gaveta no celular), menu do usuário
- [x] Navegação com os 7 módulos, filtrada por papel; "Minha escala" para funcionários
- [x] Autenticação Supabase (login, sessão, rotas protegidas, perfil inativo, guards por papel)
- [x] Validação das variáveis de ambiente (rejeita chaves secretas) e tela de configuração
- [x] Dashboard inicial com **dados de demonstração identificados** (aviso + selo em cada card)
- [x] Configurações lendo `business_settings` real do banco (somente leitura)
- [x] Migrations completas: 12 tabelas, enums, FKs, índices, constraints, RLS, auditoria, exclusão lógica
- [x] Suíte de testes do banco em PostgreSQL real (57 verificações) + 36 testes Vitest
- [x] CI GitHub Actions, `vercel.json`, `.env.example`, documentação

## Fase 2 — Cadastros ✅ concluída

- [x] Migration 004: troca obrigatória de senha e integridade funcionário/setor/cargo (+17 testes SQL)
- [x] Funcionários: cadastro completo, filtros, busca sem acentos, arquivar/restaurar, vínculo de login
- [x] Setores e cargos (cargo filtrado pelo setor; arquivamento bloqueado quando em uso)
- [x] Modelos de turno com prévia de duração bruta/líquida, horas noturnas e virada da meia-noite
- [x] Edge Function `admin-users`: convite por email, senha temporária, redefinição (admin)
- [x] Gestão de usuários: papéis, ativar/desativar, sem ações sobre a própria conta
- [x] Fluxos de senha: `/definir-senha` (convite/recuperação), "Esqueci minha senha", troca
      obrigatória, "Alterar senha" no menu; templates de email em português
- [x] Edição das configurações do estabelecimento (admin) e visualização para gerentes
- [x] Padrões: `DataTable`, `ConfirmDialog`, máscaras de data/hora, tradução de erros,
      `useAppMutation`, verificação de UPDATE bloqueado pela RLS
- [x] 102 testes Vitest, 74 verificações de banco, `deno check` na CI

## Fase 3 — Escalas ✅ concluída

- [x] Migration 005: `copy_schedule_period`, `publish_schedule_period`, `get_schedule_period_history`
      (+29 verificações SQL)
- [x] Navegação por semana alinhada ao início configurado; criação da escala (em branco ou copiando)
- [x] Grade funcionário × dia agrupada por setor (desktop) e visão por dia (smartphone)
- [x] Editor de lançamento: 6 tipos, modelos de turno, horário livre, jornada noturna, horário
      especial, observações e "aplicar também em" outros dias (gravação atômica)
- [x] Copiar semana anterior com substituição confirmada e relatório do que não foi copiado
- [x] Publicação versionada independente do rascunho, com notificação aos funcionários
- [x] Alertas da CLT na grade, no painel e no diálogo de publicação; totais semanais (horas
      líquidas/contrato e horas noturnas)
- [x] Histórico legível das alterações (quem, quando, antes → depois)
- [x] 142 testes Vitest, 103 verificações de banco

## Fase 4 — Ausências, "Minha escala" e dashboard real

- Ausências por intervalo, aprovação, cancelamento, anexo de atestado (Storage com RLS)
- Reflexo de ausências aprovadas na grade
- "Minha escala" para funcionários (escala publicada + notificações)
- Dashboard com dados reais (remoção de `demo-data.ts`)

## Fase 5 — Relatórios e acabamento

- Horas planejadas × contratadas, horas noturnas, conformidade
- Exportação CSV/PDF
- Testes E2E (Playwright), auditoria de acessibilidade e desempenho

## Pendências e riscos conhecidos

- **Tipos do banco escritos à mão** espelhando as migrations (não havia Docker/projeto para gerar).
  Após `supabase link`, rodar `npm run db:types` e revisar o diff.
- **Migrations e Edge Function ainda não aplicadas** em nenhum projeto Supabase — aguardando a
  indicação do projeto de destino.
- **Edge Function testada por unidade e `deno check`**, mas ainda não executada no runtime real do
  Supabase (requer o projeto). Validar convite e senha temporária após o deploy.
- **Templates de email e SMTP** precisam ser configurados no painel (ver README).
- **Alertas da CLT** cobrem as regras mais comuns; feriados, escala 12×36, trabalho aos domingos
  (revezamento) e regras de convenção coletiva não são avaliados.
- **Descartar alterações do rascunho** (voltar à versão publicada) ainda não existe; pode ser feito
  manualmente ou adicionado como RPC.
- **Desativar um usuário** bloqueia todo acesso a dados (RLS), mas a sessão de Auth existente continua
  válida até expirar; a tela mostra "Conta indisponível". Banir no Auth pode ser adicionado à Edge
  Function se for necessário encerrar sessões imediatamente.
- **Configurações do Auth no painel** (cadastro público desativado, política de senha, URLs) precisam ser
  feitas manualmente em produção; `supabase/config.jsonc` cobre apenas o ambiente local.
- **Componentes shadcn/ui** foram escritos a partir do código oficial porque o registro estava bloqueado
  no ambiente de criação; podem ser re-sincronizados com `npx shadcn@latest add <componente> --overwrite`.
- A tabela `published_schedule_entries` foi acrescentada à lista original para garantir a separação
  rascunho × publicação no nível do banco.
- CPF e outros dados pessoais sensíveis não foram modelados (minimização — LGPD). Incluir somente se
  houver necessidade operacional.
