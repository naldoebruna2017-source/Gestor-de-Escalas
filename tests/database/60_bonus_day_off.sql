-- =============================================================================
-- Testes das Migrations 010/011 — tipo "Day Off" e aviso na publicação.
--   gerente ativo  00000000-0000-4000-8000-000000000005
--   func1 (login)  30000000-0000-4000-8000-000000000001 ↔ perfil ...0003
--   func2 (login)  30000000-0000-4000-8000-000000000002 ↔ perfil ...0004
-- =============================================================================

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}', false);
set role authenticated;

create temp table day_off_import as
select public.import_schedule_entries($$[
  {"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-04-07","entry_type":"bonus_day_off","start_time":"10:00","break_minutes":30},
  {"row":"Linha 3","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-04-05","entry_type":"bonus_day_off"},
  {"row":"Linha 4","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-04-06","entry_type":"work","start_time":"18:00","end_time":"23:00","break_minutes":0},
  {"row":"Linha 5","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-04-06","entry_type":"day_off"}
]$$) as r;

select test.assert(
  (select (r ->> 'inserted')::int = 4 from day_off_import),
  'Day Off aceito na importação');
select test.assert(
  (select start_time is null and end_time is null and break_minutes = 0 and not is_special
     from public.schedule_entries
    where employee_id = '30000000-0000-4000-8000-000000000001' and work_date = '2027-04-07'),
  'Day Off não guarda horários (como os demais tipos que não são trabalho)');
select test.expect_error(
  $$insert into public.schedule_entries (period_id, employee_id, work_date, entry_type, start_time, end_time)
    select period_id, employee_id, '2027-04-05', 'work', '10:00', '12:00'
      from public.schedule_entries
     where employee_id = '30000000-0000-4000-8000-000000000001' and work_date = '2027-04-05'$$,
  '23514', 'trabalho no mesmo dia de um Day Off é recusado');

select test.assert(
  (select (public.publish_schedule_period(
            (select period_id from public.schedule_entries
              where employee_id = '30000000-0000-4000-8000-000000000001' and work_date = '2027-04-05'))
          ->> 'notified')::int = 2),
  'publicação notifica os dois funcionários');
reset role;

-- Funcionário 1: aviso com as datas de Day Off, em ordem.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select body like '%Seu Day Off: 05/04, 07/04.'
          and data -> 'day_off_dates' = '["2027-04-05", "2027-04-07"]'::jsonb
     from public.notifications
    where data ->> 'period_id' = (select period_id::text from public.published_schedule_entries
                                   where work_date = '2027-04-05' limit 1)),
  'funcionário com Day Off recebe as datas na notificação');
reset role;

-- Funcionário 2: só folga comum — aviso padrão, sem Day Off.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select body not like '%Day Off%' and not (data ? 'day_off_dates')
     from public.notifications
    where data ->> 'period_id' = (select period_id::text from public.published_schedule_entries
                                   where work_date = '2027-04-06' limit 1)),
  'funcionário sem Day Off recebe o aviso padrão');
select test.assert(
  (select count(*) = 0 from public.published_schedule_entries
    where employee_id = '30000000-0000-4000-8000-000000000001' and work_date between '2027-04-05' and '2027-04-11'),
  'funcionário não vê o Day Off de outro funcionário');
reset role;

select set_config('request.jwt.claims', '', false);
