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

## Fase 2 — Cadastros

- CRUD de funcionários (com exclusão lógica, setor, cargo, carga semanal, vínculo de login)
- CRUD de setores, cargos e modelos de turno (noturno, especial, intervalo)
- Gestão de usuários pelo admin: convite via Edge Function (usa `service_role` somente no servidor),
  alteração de papel, desativação
- Edição das configurações do negócio (admin)
- Padrões compartilhados: tabelas com busca/ordenação, formulários RHF + Zod, toasts, confirmações

## Fase 3 — Escalas

- Grade semanal funcionário × dia (desktop) e visão por dia (celular)
- Lançamentos de trabalho/folga/férias/atestado/falta/banco de horas, com modelos de turno
- Jornadas noturnas, intervalos e horários especiais
- **Copiar semana anterior** (RPC transacional) e edição só das diferenças
- **Publicação** independente do rascunho (RPC `SECURITY DEFINER`: snapshot + versão + notificações)
- Alertas de CLT: descanso de 11h, limite diário, carga semanal, intervalo
- Histórico de alterações por lançamento (leitura de `audit_logs`)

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
- **Migrations ainda não aplicadas** em nenhum projeto Supabase — aguardando autorização/credenciais.
- **Configurações do Auth no painel** (cadastro público desativado, política de senha, URLs) precisam ser
  feitas manualmente em produção; `supabase/config.jsonc` cobre apenas o ambiente local.
- **Componentes shadcn/ui** foram escritos a partir do código oficial porque o registro estava bloqueado
  no ambiente de criação; podem ser re-sincronizados com `npx shadcn@latest add <componente> --overwrite`.
- A tabela `published_schedule_entries` foi acrescentada à lista original para garantir a separação
  rascunho × publicação no nível do banco.
- CPF e outros dados pessoais sensíveis não foram modelados (minimização — LGPD). Incluir somente se
  houver necessidade operacional.
