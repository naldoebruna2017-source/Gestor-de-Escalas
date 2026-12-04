-- =============================================================================
-- Testes de segurança (RLS/privilégios) e integridade das migrations.
-- Executados por scripts/test-db.sh em um PostgreSQL temporário.
-- Qualquer falha aborta a execução (ON_ERROR_STOP).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Utilitários de teste
-- -----------------------------------------------------------------------------
create schema test;
grant usage on schema test to anon, authenticated;

create function test.expect_error(p_sql text, p_state text, p_label text)
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlstate = p_state then
      raise notice 'ok  %', p_label;
      return;
    end if;
    raise exception 'FALHOU [%]: esperado SQLSTATE %, obtido % (%)', p_label, p_state, sqlstate, sqlerrm;
  end;
  raise exception 'FALHOU [%]: o comando deveria ter falhado', p_label;
end;
$$;

create function test.assert(p_condition boolean, p_label text)
returns void language plpgsql as $$
begin
  if p_condition is distinct from true then
    raise exception 'FALHOU [%]', p_label;
  end if;
  raise notice 'ok  %', p_label;
end;
$$;

-- Conta linhas afetadas por um comando DML (usado para verificar filtros RLS).
create function test.affected_rows(p_sql text)
returns bigint language plpgsql as $$
declare v_count bigint;
begin
  execute p_sql;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

grant execute on all functions in schema test to anon, authenticated;

-- Identidades de teste
-- admin    00000000-0000-4000-8000-000000000001
-- manager  00000000-0000-4000-8000-000000000002
-- emp1     00000000-0000-4000-8000-000000000003
-- emp2     00000000-0000-4000-8000-000000000004

-- -----------------------------------------------------------------------------
-- 1. Criação de perfil: papel nunca vem de metadados do cliente
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001', 'admin@teste.local',   '{"full_name":"Admin Teste"}'),
  ('00000000-0000-4000-8000-000000000002', 'gerente@teste.local', '{"full_name":"Gerente Teste"}'),
  ('00000000-0000-4000-8000-000000000003', 'func1@teste.local',   '{"full_name":"Funcionário Um","role":"admin"}'),
  ('00000000-0000-4000-8000-000000000004', 'func2@teste.local',   '{}');

select test.assert(
  (select count(*) from public.profiles where role = 'employee') = 4,
  'perfis criados automaticamente como employee (ignora role nos metadados)');
select test.assert(
  (select full_name from public.profiles where id = '00000000-0000-4000-8000-000000000004') = 'func2',
  'nome padrão derivado do email');

-- Promoção do primeiro admin (operação administrativa direta).
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000001';

-- -----------------------------------------------------------------------------
-- 2. Acesso anônimo bloqueado
-- -----------------------------------------------------------------------------
set role anon;
select test.expect_error('select * from public.employees', '42501', 'anon não lê employees');
select test.expect_error('select * from public.profiles', '42501', 'anon não lê profiles');
select test.expect_error('select * from public.business_settings', '42501', 'anon não lê business_settings');
reset role;

-- -----------------------------------------------------------------------------
-- 3. Funcionário não escala privilégios
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;
select test.expect_error(
  $$update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000003'$$,
  '42501', 'funcionário não altera o próprio papel');
select test.assert(
  test.affected_rows($$update public.profiles set full_name = 'Funcionário 1' where id = '00000000-0000-4000-8000-000000000003'$$) = 1,
  'funcionário altera o próprio nome');
select test.assert(
  test.affected_rows($$update public.profiles set full_name = 'X' where id = '00000000-0000-4000-8000-000000000004'$$) = 0,
  'funcionário não altera perfil de outro usuário');
select test.assert((select count(*) from public.profiles) = 1, 'funcionário lê apenas o próprio perfil');
select test.expect_error(
  $$insert into public.departments (name) values ('Hack')$$, '42501', 'funcionário não cria departamento');
reset role;

-- -----------------------------------------------------------------------------
-- 4. Admin: cadastros e promoção de gerente
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', false);
set role authenticated;

update public.profiles set role = 'manager' where id = '00000000-0000-4000-8000-000000000002';
select test.assert(
  (select role from public.profiles where id = '00000000-0000-4000-8000-000000000002') = 'manager',
  'admin promove gerente');

insert into public.departments (id, name) values ('10000000-0000-4000-8000-000000000001', 'Salão');
select test.expect_error(
  $$insert into public.departments (name) values ('  salão ')$$, '23505', 'nome de departamento único (case-insensitive)');
insert into public.positions (id, department_id, name)
  values ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Garçom');

insert into public.employees (id, profile_id, full_name, department_id, position_id) values
  ('30000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 'Funcionário Um',
   '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000004', 'Funcionário Dois',
   '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001');

select test.expect_error(
  $$insert into public.employees (full_name, contract_weekly_minutes) values ('Acima do limite', 3000)$$,
  '23514', 'carga semanal acima de 44h rejeitada');
select test.expect_error(
  $$insert into public.employees (full_name, status) values ('Sem data', 'terminated')$$,
  '23514', 'desligado exige data de desligamento');

insert into public.shift_templates (id, name, start_time, end_time, break_minutes)
  values ('40000000-0000-4000-8000-000000000001', 'Noturno', '22:00', '04:00', 30);
select test.assert(
  (select is_overnight and gross_minutes = 360 from public.shift_templates
    where id = '40000000-0000-4000-8000-000000000001'),
  'modelo de turno noturno: atravessa meia-noite, 6h brutas');
select test.expect_error(
  $$insert into public.shift_templates (name, start_time, end_time, break_minutes) values ('Ruim', '10:00', '11:00', 60)$$,
  '23514', 'intervalo maior ou igual à jornada rejeitado');

select test.expect_error(
  $$update public.business_settings set timezone = 'Marte/Olympus' where id = 1$$,
  '22023', 'fuso horário inválido rejeitado');
select test.assert(
  test.affected_rows($$update public.business_settings set business_name = 'Bar Teste' where id = 1$$) = 1,
  'admin altera configurações');
reset role;

-- -----------------------------------------------------------------------------
-- 5. Gerente: períodos e entradas da escala
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}', false);
set role authenticated;

select test.assert(
  test.affected_rows($$update public.business_settings set business_name = 'Gerente' where id = 1$$) = 0,
  'gerente não altera configurações do negócio');
select test.expect_error(
  $$update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000002'$$,
  '42501', 'gerente não se promove a admin');

insert into public.schedule_periods (id, start_date, end_date)
  values ('50000000-0000-4000-8000-000000000001', '2026-12-07', '2026-12-13');
select test.expect_error(
  $$insert into public.schedule_periods (start_date, end_date) values ('2026-12-13', '2026-12-19')$$,
  '23P01', 'períodos de escala não se sobrepõem');
select test.expect_error(
  $$insert into public.schedule_periods (start_date, end_date) values ('2026-12-20', '2026-12-19')$$,
  '23514', 'período com fim antes do início rejeitado');

-- Jornada noturna 22:00 → 04:00 (America/Sao_Paulo = UTC-3)
insert into public.schedule_entries (id, period_id, employee_id, work_date, entry_type, shift_template_id, start_time, end_time, break_minutes)
  values ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001',
          '30000000-0000-4000-8000-000000000001', '2026-12-07', 'work',
          '40000000-0000-4000-8000-000000000001', '22:00', '04:00', 30);

select test.assert(
  (select starts_at = '2026-12-08 01:00:00+00' and ends_at = '2026-12-08 07:00:00+00' and is_overnight
     from public.schedule_entries where id = '60000000-0000-4000-8000-000000000001'),
  'jornada noturna: starts_at/ends_at calculados no fuso do estabelecimento');

select test.expect_error(
  $$insert into public.schedule_entries (period_id, employee_id, work_date, start_time, end_time)
    values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '2026-12-08', '02:00', '06:00')$$,
  '23P01', 'turnos sobrepostos (inclusive após a meia-noite) rejeitados');

-- Jornada fracionada no mesmo dia, sem sobreposição, é permitida.
insert into public.schedule_entries (period_id, employee_id, work_date, start_time, end_time)
  values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '2026-12-07', '11:00', '15:00');
select test.assert(
  (select count(*) from public.schedule_entries where employee_id = '30000000-0000-4000-8000-000000000001' and work_date = '2026-12-07') = 2,
  'jornada fracionada no mesmo dia permitida');

select test.expect_error(
  $$insert into public.schedule_entries (period_id, employee_id, work_date, entry_type)
    values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '2026-12-07', 'day_off')$$,
  '23514', 'folga e trabalho não coexistem no mesmo dia');
select test.expect_error(
  $$insert into public.schedule_entries (period_id, employee_id, work_date, start_time, end_time)
    values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '2026-12-20', '10:00', '18:00')$$,
  '23514', 'data fora do período rejeitada');
select test.expect_error(
  $$insert into public.schedule_entries (period_id, employee_id, work_date, entry_type)
    values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '2026-12-09', 'work')$$,
  '23514', 'trabalho sem horário rejeitado');
select test.expect_error(
  $$insert into public.schedule_entries (period_id, employee_id, work_date, entry_type, start_time, end_time)
    values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '2026-12-09', 'vacation', '10:00', '18:00')$$,
  '23514', 'férias com horário rejeitadas');

insert into public.schedule_entries (period_id, employee_id, work_date, entry_type)
  values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '2026-12-09', 'day_off');
select test.expect_error(
  $$insert into public.schedule_entries (period_id, employee_id, work_date, entry_type)
    values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '2026-12-09', 'medical_leave')$$,
  '23505', 'apenas um lançamento de ausência por dia');

select test.assert(
  (select has_unpublished_changes from public.schedule_periods where id = '50000000-0000-4000-8000-000000000001'),
  'alteração no rascunho marca período com mudanças não publicadas');

-- Auditoria
update public.schedule_entries set notes = 'Cobrir evento'
  where id = '60000000-0000-4000-8000-000000000001';
select test.assert(
  (select changed_fields = array['notes'] and actor_id = '00000000-0000-4000-8000-000000000002'
     from public.audit_logs
    where table_name = 'schedule_entries' and record_id = '60000000-0000-4000-8000-000000000001' and action = 'update'
    order by id desc limit 1),
  'auditoria registra campos alterados e autor');
select test.assert(
  (select count(*) from public.audit_logs where table_name = 'schedule_entries' and action = 'insert') = 3,
  'auditoria registra inserções da escala');
select test.expect_error(
  $$delete from public.audit_logs$$, '42501', 'trilha de auditoria não pode ser apagada');
select test.expect_error(
  $$update public.audit_logs set actor_id = null$$, '42501', 'trilha de auditoria não pode ser alterada');
select test.expect_error(
  $$insert into public.published_schedule_entries (period_id, version, employee_id, work_date, entry_type)
    values ('50000000-0000-4000-8000-000000000001', 1, '30000000-0000-4000-8000-000000000001', '2026-12-07', 'day_off')$$,
  '42501', 'escala publicada não é gravável pela API');

-- Ausências
insert into public.absences (employee_id, absence_type, start_date, end_date)
  values ('30000000-0000-4000-8000-000000000002', 'vacation', '2027-01-04', '2027-01-18');
select test.expect_error(
  $$insert into public.absences (employee_id, absence_type, start_date, end_date)
    values ('30000000-0000-4000-8000-000000000002', 'medical_leave', '2027-01-10', '2027-01-12')$$,
  '23P01', 'ausências ativas sobrepostas rejeitadas');
-- A revisão (autor e data) é registrada pelo banco ao aprovar (migration 007).
update public.absences set status = 'approved' where employee_id = '30000000-0000-4000-8000-000000000002';
select test.assert(
  (select reviewed_at is not null and reviewed_by = '00000000-0000-4000-8000-000000000002'
     from public.absences where employee_id = '30000000-0000-4000-8000-000000000002'),
  'aprovação registra autor e data da revisão automaticamente');

-- Notificação para o funcionário 1
insert into public.notifications (recipient_id, type, title)
  values ('00000000-0000-4000-8000-000000000003', 'schedule_published', 'Escala publicada');

select test.assert(
  test.affected_rows($$delete from public.employees where id = '30000000-0000-4000-8000-000000000002'$$) = 0,
  'gerente não exclui funcionários fisicamente (somente admin)');
reset role;

-- Publicação simulada (na Fase 2 será feita por função SECURITY DEFINER).
insert into public.published_schedule_entries (period_id, version, source_entry_id, employee_id, work_date, entry_type, start_time, end_time)
  select period_id, 1, id, employee_id, work_date, entry_type, start_time, end_time
    from public.schedule_entries;
update public.schedule_periods
   set status = 'published', published_version = 1, published_at = now(), has_unpublished_changes = false
 where id = '50000000-0000-4000-8000-000000000001';

-- -----------------------------------------------------------------------------
-- 6. Funcionário: apenas dados próprios e somente a escala publicada
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;

select test.assert((select count(*) from public.schedule_entries) = 0, 'funcionário não vê rascunho da escala');
select test.assert(
  (select count(*) from public.published_schedule_entries) = 2
  and (select bool_and(employee_id = '30000000-0000-4000-8000-000000000001') from public.published_schedule_entries),
  'funcionário vê somente a própria escala publicada');
select test.assert(
  (select count(*) from public.employees) = 1
  and (select id from public.employees) = '30000000-0000-4000-8000-000000000001',
  'funcionário vê somente o próprio cadastro');
select test.assert((select count(*) from public.schedule_periods) = 1, 'funcionário vê períodos publicados');
select test.assert((select count(*) from public.absences) = 0, 'funcionário não vê ausências de colegas');
select test.assert((select count(*) from public.audit_logs) = 0, 'funcionário não lê auditoria');
select test.assert((select count(*) from public.business_settings) = 1, 'funcionário lê configurações do negócio');
select test.expect_error(
  $$insert into public.schedule_entries (period_id, employee_id, work_date, entry_type)
    values ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '2026-12-10', 'day_off')$$,
  '42501', 'funcionário não edita a escala');
select test.assert(
  test.affected_rows($$update public.employees set full_name = 'Hack'$$) = 0,
  'funcionário não altera o próprio cadastro');

select test.assert((select count(*) from public.notifications) = 1, 'funcionário lê a própria notificação');
select test.expect_error(
  $$update public.notifications set title = 'alterado'$$, '42501', 'funcionário não altera conteúdo da notificação');
select test.assert(
  test.affected_rows($$update public.notifications set read_at = now()$$) = 1,
  'funcionário marca notificação como lida');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select count(*) filter (where recipient_id <> '00000000-0000-4000-8000-000000000004') = 0
          and count(*) filter (where title = 'Escala publicada') = 0
     from public.notifications),
  'notificação de outro usuário invisível');
select test.assert((select count(*) from public.absences) = 1, 'funcionário 2 vê as próprias ausências');
reset role;

-- -----------------------------------------------------------------------------
-- 7. Proteções administrativas
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', false);
set role authenticated;
select test.expect_error(
  $$update public.profiles set role = 'manager' where id = '00000000-0000-4000-8000-000000000001'$$,
  '23514', 'último administrador não pode ser rebaixado');

-- Gerente desativado perde o acesso de gestão.
update public.profiles set is_active = false where id = '00000000-0000-4000-8000-000000000002';
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}', false);
set role authenticated;
select test.assert((select count(*) from public.schedule_entries) = 0, 'usuário desativado perde acesso à escala');
select test.assert((select count(*) from public.business_settings) = 0, 'usuário desativado não lê configurações');
reset role;

-- Arquivamento bloqueia alterações no período.
update public.schedule_periods set status = 'archived' where id = '50000000-0000-4000-8000-000000000001';
select test.expect_error(
  $$update public.schedule_entries set notes = 'x' where id = '60000000-0000-4000-8000-000000000001'$$,
  '23514', 'período arquivado não aceita alterações');

select set_config('request.jwt.claims', '', false);
