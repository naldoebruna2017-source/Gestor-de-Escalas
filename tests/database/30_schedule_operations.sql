-- =============================================================================
-- Testes da Migration 005 — copiar semana, publicar e histórico.
-- Reutiliza o schema `test` e os dados criados pelos arquivos anteriores:
--   gerente ativo  00000000-0000-4000-8000-000000000005
--   func1 (login)  30000000-0000-4000-8000-000000000001 ↔ perfil ...0003
--   func2 (login)  30000000-0000-4000-8000-000000000002 ↔ perfil ...0004
--   cozinheiro     31000000-0000-4000-8000-000000000001 (sem login)
-- =============================================================================

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}', false);
set role authenticated;

insert into public.schedule_periods (id, start_date, end_date) values
  ('52000000-0000-4000-8000-00000000000a', '2026-12-14', '2026-12-20'),
  ('52000000-0000-4000-8000-00000000000b', '2026-12-21', '2026-12-27'),
  ('52000000-0000-4000-8000-00000000000c', '2026-12-28', '2027-01-03');

-- Semana A
insert into public.schedule_entries (period_id, employee_id, work_date, entry_type, start_time, end_time, break_minutes, notes) values
  ('52000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000001', '2026-12-14', 'work', '18:00', '02:00', 60, null),
  ('52000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000001', '2026-12-16', 'work', '10:00', '14:00', 0, 'Inventário'),
  ('52000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000001', '2026-12-20', 'work', '22:00', '04:00', 30, null),
  ('52000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000002', '2026-12-14', 'work', '02:00', '06:00', 0, null),
  ('52000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000002', '2026-12-15', 'day_off', null, null, 0, null),
  ('52000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000002', '2026-12-20', 'work', '22:00', '04:00', 0, null),
  ('52000000-0000-4000-8000-00000000000a', '31000000-0000-4000-8000-000000000001', '2026-12-17', 'work', '11:00', '19:00', 60, null);
reset role;

-- Cozinheiro desligado antes da semana B (operação administrativa).
update public.employees set status = 'terminated', termination_date = '2026-12-18'
 where id = '31000000-0000-4000-8000-000000000001';

-- -----------------------------------------------------------------------------
-- Copiar semana
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;
select test.expect_error(
  $$select public.copy_schedule_period('52000000-0000-4000-8000-00000000000a', '52000000-0000-4000-8000-00000000000b')$$,
  '42501', 'funcionário não copia escalas');
select test.expect_error(
  $$select public.publish_schedule_period('52000000-0000-4000-8000-00000000000a')$$,
  '42501', 'funcionário não publica escalas');
select test.assert(
  (select count(*) from public.get_schedule_period_history('52000000-0000-4000-8000-00000000000a')) = 0,
  'funcionário não vê histórico da escala');
reset role;

set role anon;
select test.expect_error(
  $$select public.publish_schedule_period('52000000-0000-4000-8000-00000000000a')$$,
  '42501', 'anônimo não executa funções da escala');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}', false);
set role authenticated;

create temporary table copy_result as
  select public.copy_schedule_period('52000000-0000-4000-8000-00000000000a', '52000000-0000-4000-8000-00000000000b') as r;

select test.assert(
  (select (r ->> 'copied')::int = 5 and jsonb_array_length(r -> 'skipped') = 2 from copy_result),
  'cópia: 5 lançamentos copiados, 2 ignorados (desligado + conflito)');
select test.assert(
  (select bool_or(item ->> 'reason' like 'Funcionário desligado%') and bool_or(item ->> 'reason' like 'Conflito%')
     from copy_result, jsonb_array_elements(r -> 'skipped') item),
  'cópia informa o motivo de cada lançamento ignorado');
select test.assert(
  (select count(*) = 1 from public.schedule_entries
    where period_id = '52000000-0000-4000-8000-00000000000b' and work_date = '2026-12-21'
      and employee_id = '30000000-0000-4000-8000-000000000001' and start_time = '18:00'),
  'datas deslocadas em 7 dias, horários preservados');
select test.assert(
  (select notes = 'Inventário' from public.schedule_entries
    where period_id = '52000000-0000-4000-8000-00000000000b' and work_date = '2026-12-23'),
  'observações copiadas');
select test.assert(
  (select ends_at = '2026-12-28 07:00:00+00' from public.schedule_entries
    where period_id = '52000000-0000-4000-8000-00000000000b' and work_date = '2026-12-27'
      and employee_id = '30000000-0000-4000-8000-000000000001'),
  'jornada noturna copiada termina no dia seguinte (fuso do estabelecimento)');

select test.expect_error(
  $$select public.copy_schedule_period('52000000-0000-4000-8000-00000000000a', '52000000-0000-4000-8000-00000000000b')$$,
  '23514', 'cópia sobre semana com lançamentos exige confirmação');
select test.expect_error(
  $$select public.copy_schedule_period('52000000-0000-4000-8000-00000000000b', '52000000-0000-4000-8000-00000000000b')$$,
  '22023', 'origem e destino iguais rejeitados');

select test.assert(
  (select (public.copy_schedule_period('52000000-0000-4000-8000-00000000000a', '52000000-0000-4000-8000-00000000000b', true) ->> 'removed')::int = 5),
  'cópia com substituição remove os lançamentos anteriores');
select test.assert(
  (select count(*) = 5 from public.schedule_entries where period_id = '52000000-0000-4000-8000-00000000000b'),
  'semana substituída mantém apenas a nova cópia');

-- -----------------------------------------------------------------------------
-- Publicar
-- -----------------------------------------------------------------------------
select test.expect_error(
  $$select public.publish_schedule_period('52000000-0000-4000-8000-00000000000c')$$,
  '23514', 'escala vazia não é publicada');

select test.assert(
  (select r ->> 'version' = '1' and r ->> 'entries' = '5' and r ->> 'notified' = '2'
     from (select public.publish_schedule_period('52000000-0000-4000-8000-00000000000b') as r) x),
  'publicação v1: 5 lançamentos, 2 funcionários notificados');
select test.assert(
  (select status = 'published' and published_version = 1 and not has_unpublished_changes
          and published_by = '00000000-0000-4000-8000-000000000005'
     from public.schedule_periods where id = '52000000-0000-4000-8000-00000000000b'),
  'período marcado como publicado (versão, autor, sem pendências)');
select test.expect_error(
  $$select public.publish_schedule_period('52000000-0000-4000-8000-00000000000b')$$,
  '23514', 'republicar sem alterações rejeitado');

-- Alteração no rascunho após publicar
update public.schedule_entries set notes = 'Reunião às 9h'
 where period_id = '52000000-0000-4000-8000-00000000000b' and work_date = '2026-12-23';
select test.assert(
  (select has_unpublished_changes from public.schedule_periods where id = '52000000-0000-4000-8000-00000000000b'),
  'edição após publicar marca alterações pendentes');
reset role;

-- O funcionário continua vendo a versão publicada.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select notes = 'Inventário' and version = 1 from public.published_schedule_entries
    where period_id = '52000000-0000-4000-8000-00000000000b' and work_date = '2026-12-23'),
  'rascunho alterado não afeta a versão publicada');
select test.assert(
  (select count(*) = 1 from public.notifications
    where type = 'schedule_published' and data ->> 'period_id' = '52000000-0000-4000-8000-00000000000b'),
  'funcionário recebeu notificação de publicação');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select (public.publish_schedule_period('52000000-0000-4000-8000-00000000000b') ->> 'version') = '2'),
  'republicação gera versão 2');

-- Remove o funcionário 2 da escala e publica: ele ainda deve ser notificado.
delete from public.schedule_entries
 where period_id = '52000000-0000-4000-8000-00000000000b'
   and employee_id = '30000000-0000-4000-8000-000000000002';
select test.assert(
  (select (r ->> 'version') = '3' and (r ->> 'notified') = '2'
     from (select public.publish_schedule_period('52000000-0000-4000-8000-00000000000b') as r) x),
  'funcionário removido da escala também é notificado');

-- Histórico
select test.assert(
  (select count(*) filter (where table_name = 'schedule_periods') >= 3
      and count(*) filter (where table_name = 'schedule_entries' and action = 'delete') >= 2
      and bool_and(actor_name is not null)
     from public.get_schedule_period_history('52000000-0000-4000-8000-00000000000b')),
  'histórico inclui publicações, exclusões e autores');
select test.assert(
  (select employee_name = 'Funcionário Um' and changed_fields = array['notes']
     from public.get_schedule_period_history('52000000-0000-4000-8000-00000000000b')
    where table_name = 'schedule_entries' and action = 'update'
    limit 1),
  'histórico identifica funcionário e campos alterados');
select test.assert(
  (select count(*) = 3 from public.get_schedule_period_history('52000000-0000-4000-8000-00000000000b', 3)),
  'histórico respeita o limite');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select count(*) = 3 from public.notifications
    where data ->> 'period_id' = '52000000-0000-4000-8000-00000000000b'),
  'funcionário 1 notificado a cada versão');
select test.assert(
  (select bool_and(version = 3) from public.published_schedule_entries where period_id = '52000000-0000-4000-8000-00000000000b'),
  'funcionário vê somente a versão vigente');
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select count(*) = 0 from public.published_schedule_entries where period_id = '52000000-0000-4000-8000-00000000000b'),
  'funcionário removido não vê lançamentos na nova versão');
select test.assert(
  (select title = 'Escala atualizada' from public.notifications order by created_at desc limit 1),
  'funcionário removido recebe aviso de alteração');
reset role;

select set_config('request.jwt.claims', '', false);
