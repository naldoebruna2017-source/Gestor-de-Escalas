# Banco de dados

PostgreSQL (Supabase). O schema é definido **somente** por migrations em `supabase/migrations`,
aplicadas em ordem:

| Migration                                   | Conteúdo                                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `20261204183623_foundation.sql`             | Extensão `btree_gist`, schema `private`, enums, funções utilitárias, `profiles`, funções de autorização, `business_settings`         |
| `20261204183742_core_tables.sql`            | Demais tabelas, índices, constraints, triggers de validação, `updated_at` e auditoria                                                |
| `20261204183841_security_policies.sql`      | Privilégios (GRANT/REVOKE) e políticas RLS                                                                                           |
| `20261204183914_registry_integrity.sql`     | Troca obrigatória de senha (`profiles.must_change_password`) e integridade entre funcionários, setores e cargos                      |
| `20261204183958_schedule_operations.sql`    | Funções `copy_schedule_period`, `publish_schedule_period`, `get_schedule_period_history` e índice do histórico                       |
| `20261204184117_foreign_key_indexes.sql`    | Índices das chaves estrangeiras de autoria (apontados pelo Performance Advisor)                                                      |
| `20261204191115_absences_workflow.sql`      | Revisão automática de ausências, notificação ao funcionário e bucket privado de comprovantes com RLS                                 |
| `20261204193956_report_indexes.sql`         | Índice por data da escala publicada (relatórios por período)                                                                         |
| `20261205220146_push_notifications.sql`     | `push_subscriptions` (RLS do dono; RPCs `register_`/`unregister_push_subscription`), `notifications.push_sent_at` e Realtime do sino |
| `20261209225429_employee_establishment.sql` | `employees.establishment`: estabelecimento (unidade) do funcionário, opcional                                                        |

Nunca edite uma migration já aplicada em produção: crie uma nova. Os nomes dos arquivos seguem as
versões registradas no projeto Supabase (`supabase_migrations.schema_migrations`), para que
`supabase db push` aplique apenas o que for novo.

**Projeto de produção:** `gestor-escalas` (ref `mxukmtyjvbckpepgdxgn`, região `sa-east-1`, São Paulo).

## Diagrama

```
auth.users 1─1 profiles ─┬─< notifications
                         └─(0..1)─ employees >─ departments
                                       │   └──> positions >─ departments
                                       ├─< absences
                                       ├─< schedule_entries >─ schedule_periods
                                       │        └──> shift_templates
                                       └─< published_schedule_entries >─ schedule_periods
business_settings (linha única)      audit_logs (gravado por trigger)
```

## Tabelas

| Tabela                       | Finalidade                                                                              | Exclusão                             |
| ---------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------ |
| `profiles`                   | Um por usuário do Auth: nome, email, `role`, `is_active`                                | Cascata ao remover o usuário do Auth |
| `business_settings`          | Linha única (`id = 1`): nome, fuso, início da semana, limites da CLT                    | —                                    |
| `departments`                | Setores (salão, cozinha, bar…)                                                          | Lógica (`deleted_at`)                |
| `positions`                  | Cargos, opcionalmente ligados a um setor                                                | Lógica                               |
| `employees`                  | Funcionários (com estabelecimento opcional); `profile_id` opcional liga ao login        | Lógica                               |
| `shift_templates`            | Modelos de turno reutilizáveis (`gross_minutes`, `is_overnight` gerados)                | Lógica / `is_active`                 |
| `schedule_periods`           | Período da escala (até 31 dias); status, versão publicada, flag de alterações pendentes | Lógica                               |
| `schedule_entries`           | **Rascunho**: um lançamento por funcionário/data/turno                                  | Física (auditada)                    |
| `published_schedule_entries` | **Versão publicada** vigente (cópia imutável via API)                                   | Cascata do período                   |
| `absences`                   | Férias, atestados, faltas, folgas, banco de horas por intervalo de datas                | `status = cancelled`                 |
| `notifications`              | Notificações por destinatário                                                           | Pelo destinatário                    |
| `push_subscriptions`         | Aparelhos inscritos para push (um por endpoint); escrita só pelas RPCs de registro      | Pelo dono                            |
| `audit_logs`                 | Histórico de alterações                                                                 | Nunca (imutável via API)             |

### Enums

- `app_role`: `admin`, `manager`, `employee`
- `schedule_entry_type`: `work` (Trabalho), `day_off` (Folga), `bonus_day_off` (Day Off — folga
  concedida além da semanal), `vacation` (Férias), `medical_leave` (Atestado), `absence` (Falta),
  `time_bank` (Banco de horas)
- `absence_type`: os mesmos, exceto `work` e `bonus_day_off`
- `absence_status`: `pending`, `approved`, `rejected`, `cancelled`
- `schedule_period_status`: `draft`, `published`, `archived`
- `employment_status`: `active`, `on_leave`, `terminated`

## Regras de negócio no banco

**Jornadas e escala**

- Horários são `time` locais; `work_date` é a data de **início** da jornada. Se `end_time <= start_time`
  a jornada termina no dia seguinte (`is_overnight`).
- O trigger `prepare_schedule_entry` calcula `starts_at`/`ends_at` (`timestamptz`) no fuso de
  `business_settings` — base para checagens de sobreposição e descanso entre jornadas.
- Constraint de exclusão (`btree_gist`): **um funcionário não tem dois turnos sobrepostos**, inclusive
  através da meia-noite. Jornadas fracionadas no mesmo dia são permitidas.
- `work` exige horários; demais tipos não podem ter horário, intervalo, modelo ou flag especial.
- Intervalo menor que a duração da jornada; no máximo um lançamento de não-trabalho por dia; trabalho e
  não-trabalho não coexistem no mesmo dia.
- A data deve estar dentro do período; períodos arquivados ou removidos não aceitam alterações.
- Qualquer alteração no rascunho liga `schedule_periods.has_unpublished_changes`.
- Períodos não se sobrepõem (exclusão por `daterange`).

**Rascunho × publicação** — `schedule_entries` é editado livremente pela gestão e é invisível aos
funcionários. A publicação substitui a cópia em `published_schedule_entries`, incrementa
`published_version` e limpa a flag de pendências, numa única transação.

### Funções da escala (RPC)

| Função                                              | Segurança                                      | Comportamento                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `copy_schedule_period(origem, destino, substituir)` | `SECURITY INVOKER` (RLS e triggers se aplicam) | Copia os lançamentos deslocando as datas. Exige confirmação (`substituir`) se o destino tiver lançamentos. Cada linha é inserida isoladamente: funcionários desligados/arquivados e conflitos (ex.: turno noturno da semana anterior) são **ignorados e listados** com o motivo, sem abortar a cópia.                                                                                                                                                |
| `publish_schedule_period(periodo)`                  | `SECURITY DEFINER` + checagem `is_staff()`     | Bloqueia o período (`FOR UPDATE`), recusa escala vazia ou sem alterações, grava a nova versão, marca o período como publicado e notifica os funcionários com login ativo — inclusive quem foi **removido** da escala na nova versão (`schedule_published` na v1, `schedule_changed` nas seguintes).                                                                                                                                                  |
| `import_schedule_entries(linhas, modo)`             | `SECURITY INVOKER` + checagem `is_staff()`     | Importação de planilha (até 3000 linhas, JSON). Valida cada linha (funcionário ativo e não desligado na data, turno existente, horários), cria as semanas que faltarem (sem sobrepor existentes; semanas arquivadas são recusadas) e grava no **rascunho**. Modo `replace` substitui os lançamentos dos mesmos funcionário/dia; `fill` mantém os dias já lançados. **Tudo ou nada**: qualquer erro desfaz a importação e indica a linha da planilha. |
| `get_schedule_period_history(periodo, limite)`      | `SECURITY INVOKER` (RLS de `audit_logs`)       | Eventos de lançamentos e do período, com nome do autor e do funcionário. Funcionários recebem lista vazia.                                                                                                                                                                                                                                                                                                                                           |

Todas têm `EXECUTE` revogado de `anon`/`public` e concedido apenas a `authenticated`.

> **Security Advisor do Supabase:** o aviso `authenticated_security_definer_function_executable`
> para `publish_schedule_period` é **intencional**. A função precisa gravar em
> `published_schedule_entries` e `notifications`, que a API não pode gravar diretamente, e sua
> primeira instrução recusa quem não é admin/gerente ativo (coberto pelos testes de banco).

**Cadastros** — nomes únicos (sem diferenciar maiúsculas) entre registros não excluídos; carga semanal
de 1h a 44h; desligamento exige data; ausências ativas (`pending`/`approved`) não se sobrepõem;
aprovação/recusa exige `reviewed_at`; fuso horário validado contra `pg_timezone_names`.

**Valores padrão da CLT** em `business_settings`: jornada 8h/dia e 44h/semana, limite diário 10h
(art. 59), descanso entre jornadas 11h (art. 66), intervalo de 1h acima de 6h (art. 71), período noturno
22h–5h (art. 73).

## Segurança

### Funções de autorização (`schema private`, não exposto pela API)

| Função                                      | Retorno                                                              |
| ------------------------------------------- | -------------------------------------------------------------------- |
| `private.current_app_role()`                | Papel do usuário autenticado se o perfil estiver ativo; senão `null` |
| `private.is_admin()` / `private.is_staff()` | Admin / admin ou gerente (ativos)                                    |
| `private.current_employee_id()`             | Funcionário vinculado ao usuário (ativo, não excluído)               |

São `SECURITY DEFINER` com `search_path = ''` (evita recursão de RLS e sequestro de `search_path`) e
usadas nas políticas como `(select private.fn())` para serem avaliadas uma vez por consulta.

### Privilégios

`anon` não tem acesso a nenhuma tabela. `authenticated` recebe apenas o necessário: sem `INSERT/DELETE`
em `profiles` e `business_settings`; somente `SELECT` em `published_schedule_entries` e `audit_logs`;
em `notifications`, `UPDATE` apenas da coluna `read_at`.

### Políticas RLS (resumo)

| Tabela                                        | Gestão (admin/gerente)          | Funcionário                              |
| --------------------------------------------- | ------------------------------- | ---------------------------------------- |
| `profiles`                                    | lê todos; admin altera          | lê/altera o próprio (nome)               |
| `business_settings`                           | lê; **admin** altera            | lê                                       |
| `departments`, `positions`, `shift_templates` | CRUD (exclusão física só admin) | lê os ativos                             |
| `employees`                                   | CRUD (exclusão física só admin) | lê o próprio cadastro                    |
| `schedule_periods`                            | CRUD (exclusão física só admin) | lê períodos publicados/arquivados        |
| `schedule_entries`                            | CRUD                            | **sem acesso**                           |
| `published_schedule_entries`                  | lê                              | lê os próprios                           |
| `absences`                                    | CRUD (exclusão física só admin) | lê as próprias                           |
| `notifications`                               | cria                            | lê, marca como lida e exclui as próprias |
| `audit_logs`                                  | lê                              | sem acesso                               |

Usuário com perfil desativado (`is_active = false`) perde todo acesso além do próprio perfil.

### Proteções adicionais (triggers)

- `handle_new_user`: cria o perfil com papel **sempre** `employee` (ignora metadados enviados pelo cliente).
- `protect_profile_privileges`: só admin altera `role`, `is_active` e `email` e **liga**
  `must_change_password` (o próprio usuário só pode desligá-la, após definir a senha); impede remover o
  último administrador ativo.
- `validate_employee_assignment`: funcionário só recebe setor/cargo **ativos**, e o cargo precisa
  pertencer ao setor do funcionário (cargos sem setor valem para qualquer setor).
- `validate_department_reference`: cargos e turnos não podem usar setor arquivado.
- `prevent_archiving_in_use`: setor com funcionários, cargos ou turnos ativos — ou cargo com
  funcionários ativos — não pode ser arquivado (a mensagem informa quantos registros impedem).
- `validate_position_department_change`: mudar o setor de um cargo exige que seus funcionários estejam
  nesse setor.

### Operações administrativas fora do banco

Criar contas, enviar convites e definir senhas exigem a API administrativa do Supabase Auth. Elas ficam
na Edge Function `admin-users` (`supabase/functions/admin-users`), que:

1. valida o JWT do chamador no Auth;
2. confirma **no banco**, a cada chamada, que ele é administrador ativo;
3. valida a entrada (email, papel, política de senha, funcionário existente e sem login);
4. cria/convida o usuário, aplica papel e vínculo — e **desfaz a conta** se alguma etapa falhar;
5. nunca devolve detalhes internos de erro ao cliente.

A `service_role` existe apenas no ambiente da função; o frontend nunca a recebe.

A Edge Function `sheet-download` (importação por link do Google Sheets) **não** usa a `service_role`:
valida o token, lê o papel com a RLS do próprio chamador (admin/gerente ativo) e baixa apenas a
exportação `.xlsx` montada a partir do identificador da planilha, seguindo redirecionamentos só para
hosts do Google, com limite de 10 MB e tempo máximo. A gravação continua passando pela RPC acima.

A Edge Function `push-dispatch` (notificações no celular) usa a `service_role` **somente no
servidor**: confirma no banco que o chamador é administrador/gerente ativo, "reserva" as notificações
pendentes (`push_sent_at` nulo, criadas nas últimas 48 h) com um único `UPDATE` — chamadas simultâneas
não enviam em dobro — e envia o Web Push com a chave privada VAPID guardada nos secrets da função.
Aparelhos desinscritos (404/410) são removidos de `push_subscriptions`.

### Atualizações bloqueadas pela RLS

Um `UPDATE` filtrado pela RLS não gera erro no PostgreSQL — apenas afeta zero linhas. Todos os
serviços do frontend pedem as linhas alteradas (`.select('id')`) e falham explicitamente quando nada
foi alterado (`ensureAffected`), para nunca exibir um falso "salvo".

## Ausências e comprovantes

- `prepare_absence` registra **quem revisou e quando** ao aprovar/recusar (valores enviados pelo
  cliente são ignorados); voltar para pendente limpa a revisão; cancelar preserva quem aprovou; editar
  sem mudar o status não altera a revisão.
- `notify_absence_status` notifica o funcionário (login ativo) quando a ausência é aprovada, recusada
  ou cancelada (`absence_updated`). Pendências não geram notificação.
- Comprovantes ficam no bucket **privado** `absence-documents` (até 5 MB; PDF, JPG, PNG, WEBP), no
  caminho `<employee_id>/<absence_id>/<arquivo>` — garantido pela constraint
  `absences_document_path_prefix`. Políticas em `storage.objects`: gestão lê, envia, substitui e
  remove; o funcionário apenas **lê** arquivos da própria pasta. O app abre o arquivo por URL assinada
  válida por 5 minutos.

## Auditoria

`private.audit_row_change` grava em `audit_logs` toda inserção, alteração e exclusão em `profiles`,
`business_settings`, `departments`, `positions`, `employees`, `shift_templates`, `schedule_periods`,
`schedule_entries` e `absences`, com dados antigos/novos (`jsonb`), lista de campos alterados, autor
(`auth.uid()`) e origem. Atualizações sem mudança real não são registradas. A tabela não aceita
escrita nem exclusão pela API.

## Testes

`npm run test:db` cria um cluster PostgreSQL temporário, carrega `tests/database/00_supabase_stub.sql`
(roles `anon`/`authenticated`/`service_role`, `auth.users`, `auth.uid()` e os privilégios padrão do
Supabase — **somente para teste**), aplica as migrations e o seed e executa, em ordem, os arquivos `tests/database/[1-9]*.sql`
(segurança/integridade, cadastros, operações da escala e ausências e importação, Day Off, push, estabelecimento — 170 verificações). Qualquer falha encerra com
código de erro (usado na CI).
