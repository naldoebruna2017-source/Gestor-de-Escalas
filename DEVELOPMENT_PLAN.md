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

## Fase 4 — Ausências, Minha escala e dashboard real ✅ concluída

- [x] Migration 007: revisão automática de ausências, notificação ao funcionário e bucket privado de
      comprovantes com RLS (+15 verificações SQL; aplicada no Supabase)
- [x] Folgas e ausências: registro por período, aprovar/recusar/cancelar, comprovante (PDF/imagem até
      5 MB) aberto por URL assinada, filtros por situação, tipo e período
- [x] Ausências aprovadas na grade da escala e alerta de trabalho lançado durante ausência
- [x] Minha escala: semana publicada, totais (horas e noturnas), ausências; aviso quando a semana não
      foi publicada ou o login não está vinculado
- [x] Sino de notificações no cabeçalho (não lidas, marcar uma/todas como lidas, atualização a cada minuto)
- [x] Dashboard com dados reais e pendências (escala não criada/publicada, alterações, ausências
      pendentes); dados de demonstração removidos
- [x] 163 testes Vitest, 118 verificações de banco

## Fase 5 — Relatórios ✅ concluída

- [x] Migration 008: índice por data da escala publicada (aplicada no Supabase)
- [x] Relatório por período (até 92 dias) com atalhos (este mês, mês anterior, últimas 4 semanas),
      escala publicada ou rascunho e filtro por setor
- [x] Por funcionário: dias trabalhados, horas planejadas, contrato proporcional (admissão e
      desligamento), saldo, horas noturnas, domingos, dias acima da jornada padrão, ausências por tipo
      (a aprovada prevalece sobre a escala) e alertas da CLT
- [x] Regras semanais avaliadas por semana completa (evita falso "sem folga" em períodos longos)
- [x] Gráfico horas planejadas × contrato, exportação CSV para Excel e impressão/PDF com layout claro
- [x] Leitura paginada (limite de 1000 linhas da API) com ordenação determinística
- [x] 177 testes Vitest, 118 verificações de banco

## Importação de planilhas ✅ concluída

- [x] Migration 009: RPC `import_schedule_entries` (tudo ou nada, modos substituir/preencher, cria as
      semanas que faltarem, erros com a linha da planilha) — aplicada no Supabase
- [x] Edge Function `sheet-download`: link do Google Sheets ("qualquer pessoa com o link"), sem
      `service_role`, protegida contra SSRF — publicada no Supabase
- [x] Leitura de .xlsx (todas as abas) e .csv (`;`/`,`, UTF-8 ou Windows-1252); modelo para download
- [x] Formatos grade (funcionários × datas, várias semanas por aba) e lista; células com horários,
      nomes de turno, folga/férias/atestado/falta/banco de horas, turnos fracionados e especiais
- [x] Associação automática de nomes (matrícula, nome, nome de exibição) com ajuste manual ou "Ignorar"
- [x] Pré-visualização com conflitos, sobreposições e alertas da CLT; opção de importar sem as linhas
      com erro
- [x] 221 testes Vitest, 145 verificações de banco
- [ ] Ajustar o leitor ao layout exato da planilha atual do bar (aguardando a planilha)

## Day Off ✅ concluído

- [x] Migration 010: tipo de lançamento `bonus_day_off` ("Day Off"), sem horas, conta como descanso
- [x] Migration 011: a notificação de publicação informa a cada funcionário as datas do seu Day Off
- [x] Editor, grade, relatórios (coluna própria) e importação ("Day Off"/"DO")
- [x] 223 testes Vitest, 152 verificações de banco

## Lançamento em massa ✅ concluído

- [x] "Lançar em massa" na tela de Escalas: marcar funcionários (por setor, busca ou todos) e dias da
      semana e gravar o mesmo lançamento para todos; manter ou substituir dias já lançados
- [x] Grava pela RPC `import_schedule_entries` (tudo ou nada, validada no banco); dias fora do
      contrato do funcionário são ignorados e avisados
- [x] Campos do lançamento compartilhados com o editor individual (`EntryFields`)
- [x] 227 testes Vitest, 152 verificações de banco

## Escala individual ✅ concluída

- [x] Clicar no nome do funcionário (grade ou lista do celular) abre a escala da semana dele, dia a
      dia: horários, horas líquidas, intervalo, modelo, observações, Day Off/folgas, ausências
      aprovadas, alertas da CLT e totais — somente leitura, sem alterar a escala geral
- [x] 228 testes Vitest, 152 verificações de banco

## Lançar em massa no lançamento individual ✅ concluído

- [x] No "Novo lançamento", abaixo de "Modelo de turno": "Lançar em massa" abre a seleção de outros
      funcionários (setor, busca, todos) que recebem o mesmo lançamento, combinável com "Aplicar
      também em" outros dias; gravação única (tudo ou nada)
- [x] Seleção de funcionários compartilhada com o diálogo de lançamento em massa (`EmployeePicker`)
- [x] 230 testes Vitest, 152 verificações de banco

## Alertas de notificação (som, tempo real e push no celular) ✅ concluído

- [x] Sino atualiza na hora (Supabase Realtime, com a RLS valendo) e toca um alerta curto com aviso na
      tela quando chega notificação nova (som liberado após o primeiro toque na página)
- [x] Migration 012: `push_subscriptions` (escrita só por RPC; cada usuário vê/remove os próprios),
      `notifications.push_sent_at` e publicação Realtime de `notifications`
- [x] App instalável (manifest, ícones, service worker só de push — sem cache) e botão "Ativar
      notificações neste aparelho" no sino; orientação para iPhone (Tela de Início, iOS 16.4+)
- [x] Edge Function `push-dispatch` (somente gestão; reserva atômica, sem envio em dobro; remove
      aparelhos desinscritos), chamada após publicar escala e após registrar/responder ausências
- [x] Ao sair, o aparelho deixa de receber os avisos daquela conta
- [x] 246 testes Vitest, 164 verificações de banco

## Estabelecimento no cadastro de funcionários ✅ concluído

- [x] Migration 013: `employees.establishment` (opcional, até 80 caracteres; mesmas regras de acesso do cadastro)
- [x] Campo "Estabelecimento" no cadastro (com sugestões dos já usados), coluna, busca e linha no celular
- [x] 246 testes Vitest, 170 verificações de banco

## Próximos passos sugeridos

- Testes E2E (Playwright) contra um projeto Supabase de homologação.
- Feriados nacionais/municipais e regras de convenção coletiva nos alertas e relatórios.
- Solicitação de ausência pelo funcionário.

## Pendências e riscos conhecidos

- **Supabase publicado** (projeto `gestor-escalas`, sa-east-1): 13 migrations, tipos gerados do
  banco real e Edge Functions `admin-users`, `sheet-download` e `push-dispatch` (respostas de autenticação verificadas). Falta validar
  convite/senha temporária com um administrador real.
- **Templates de email e SMTP** precisam ser configurados no painel (ver README).
- **Alertas da CLT** cobrem as regras mais comuns; feriados, escala 12×36, trabalho aos domingos
  (revezamento) e regras de convenção coletiva não são avaliados.
- **Descartar alterações do rascunho** (voltar à versão publicada) ainda não existe; pode ser feito
  manualmente ou adicionado como RPC.
- **Solicitação de ausência pelo próprio funcionário** não existe: ausências são registradas pela
  gestão. Pode ser adicionada com uma política de INSERT restrita a status `pending`.
- **Push no celular** exige que o funcionário tenha login e ative o aviso no próprio aparelho; no
  iPhone, só com o app adicionado à Tela de Início (iOS 16.4+).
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
