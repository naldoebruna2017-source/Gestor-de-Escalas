-- =============================================================================
-- Testes da Migration 009 — importação de escalas por planilha.
-- Reutiliza o schema `test` e os dados criados pelos arquivos anteriores:
--   gerente ativo  00000000-0000-4000-8000-000000000005
--   func1 (login)  30000000-0000-4000-8000-000000000001 ↔ perfil ...0003
--   func2 (login)  30000000-0000-4000-8000-000000000002 ↔ perfil ...0004
--   cozinheiro     31000000-0000-4000-8000-000000000001 (desligado em 18/12/2026)
-- Semana configurada para começar na segunda-feira (padrão).
-- =============================================================================

create function test.expect_message(p_sql text, p_state text, p_fragment text, p_label text)
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlstate = p_state and position(p_fragment in sqlerrm) > 0 then
      raise notice 'ok  %', p_label;
      return;
    end if;
    raise exception 'FALHOU [%]: esperado % contendo "%", obtido % (%)', p_label, p_state, p_fragment, sqlstate, sqlerrm;
  end;
  raise exception 'FALHOU [%]: o comando deveria ter falhado', p_label;
end;
$$;

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;
select test.expect_error(
  $$select public.import_schedule_entries('[{"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-02-01","entry_type":"day_off"}]')$$,
  '42501', 'funcionário não importa escalas');
reset role;

set role anon;
select test.expect_error(
  $$select public.import_schedule_entries('[]')$$,
  '42501', 'anônimo não executa a importação');
reset role;

-- -----------------------------------------------------------------------------
-- Validações de entrada
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}', false);
set role authenticated;

select test.expect_error($$select public.import_schedule_entries('[]')$$, '22023', 'importação vazia rejeitada');
select test.expect_error($$select public.import_schedule_entries('{}')$$, '22023', 'objeto em vez de lista rejeitado');
select test.expect_error(
  $$select public.import_schedule_entries('[{"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-02-01","entry_type":"day_off"}]', 'merge')$$,
  '22023', 'modo desconhecido rejeitado');
select test.expect_message(
  $$select public.import_schedule_entries('[{"row":"Linha 7","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"31/02/2027","entry_type":"day_off"}]')$$,
  '22023', 'Linha 7', 'data inválida aponta a linha');
select test.expect_message(
  $$select public.import_schedule_entries('[{"row":"Linha 3","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-02-01","entry_type":"sabático"}]')$$,
  '22023', 'Linha 3', 'tipo inválido aponta a linha');
select test.expect_message(
  $$select public.import_schedule_entries('[{"row":"Linha 4","employee_id":"31000000-0000-4000-8000-000000000001","work_date":"2027-02-01","entry_type":"day_off"}]')$$,
  '23514', 'Linha 4: funcionário inexistente, arquivado ou desligado', 'funcionário desligado rejeitado');
select test.expect_message(
  $$select public.import_schedule_entries('[{"row":"Linha 5","employee_id":"39999999-0000-4000-8000-000000000001","work_date":"2027-02-01","entry_type":"day_off"}]')$$,
  '23514', 'Linha 5', 'funcionário inexistente rejeitado');
select test.assert(
  (select count(*) = 0 from public.schedule_periods where start_date >= '2027-02-01'),
  'validações falhas não criam semanas');

-- -----------------------------------------------------------------------------
-- Importação válida: cria as semanas e grava o rascunho
-- -----------------------------------------------------------------------------
create temporary table import_result as
  select public.import_schedule_entries($$[
    {"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-02-01","entry_type":"work","start_time":"18:00","end_time":"02:00","break_minutes":60,"notes":"Abertura"},
    {"row":"Linha 3","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-02-02","entry_type":"day_off","start_time":"10:00","break_minutes":30,"is_special":true},
    {"row":"Linha 4","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-02-03","entry_type":"work","start_time":"10:00","end_time":"16:00","break_minutes":15,"is_special":true},
    {"row":"Linha 5","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-02-08","entry_type":"vacation"}
  ]$$::jsonb) as r;

select test.assert(
  (select (r ->> 'inserted')::int = 4 and (r ->> 'removed')::int = 0 and (r ->> 'skipped')::int = 0
          and (r ->> 'periods_created')::int = 2 and jsonb_array_length(r -> 'period_ids') = 2
     from import_result),
  'importação grava 4 lançamentos e cria 2 semanas');
select test.assert(
  (select array_agg(start_date::text || '/' || end_date::text order by start_date)
          = array['2027-02-01/2027-02-07', '2027-02-08/2027-02-14']
     from public.schedule_periods where start_date >= '2027-02-01'),
  'semanas criadas de segunda a domingo');
select test.assert(
  (select starts_at = '2027-02-01 21:00:00+00' and ends_at = '2027-02-02 05:00:00+00' and break_minutes = 60
          and notes = 'Abertura'
     from public.schedule_entries
    where employee_id = '30000000-0000-4000-8000-000000000001' and work_date = '2027-02-01'),
  'jornada noturna importada com instantes calculados');
select test.assert(
  (select start_time is null and break_minutes = 0 and not is_special
     from public.schedule_entries
    where employee_id = '30000000-0000-4000-8000-000000000001' and work_date = '2027-02-02'),
  'folga ignora horário, intervalo e destaque');
select test.assert(
  (select count(*) = 4 from public.audit_logs
    where table_name = 'schedule_entries' and action = 'insert'
      and actor_id = '00000000-0000-4000-8000-000000000005'
      and (new_data ->> 'work_date') >= '2027-02-01'),
  'lançamentos importados registrados no histórico');

-- Período existente irregular: a nova semana é recortada para não sobrepor.
insert into public.schedule_periods (start_date, end_date) values ('2027-03-03', '2027-03-05');
select public.import_schedule_entries($$[
  {"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-03-01","entry_type":"day_off"},
  {"row":"Linha 3","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-03-04","entry_type":"day_off"},
  {"row":"Linha 4","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-03-07","entry_type":"day_off"}
]$$::jsonb);
select test.assert(
  (select array_agg(start_date::text || '/' || end_date::text order by start_date)
          = array['2027-03-01/2027-03-02', '2027-03-03/2027-03-05', '2027-03-06/2027-03-07']
     from public.schedule_periods where start_date between '2027-03-01' and '2027-03-07'),
  'semanas criadas respeitam períodos existentes');

-- -----------------------------------------------------------------------------
-- Modos substituir / preencher
-- -----------------------------------------------------------------------------
select test.assert(
  (select (r ->> 'removed')::int = 1 and (r ->> 'inserted')::int = 1
     from (select public.import_schedule_entries($$[
       {"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-02-01","entry_type":"work","start_time":"19:00","end_time":"23:00"}
     ]$$::jsonb, 'replace') as r) s),
  'modo substituir troca o lançamento do dia');
select test.assert(
  (select count(*) = 1 and min(start_time) = '19:00'
     from public.schedule_entries
    where employee_id = '30000000-0000-4000-8000-000000000001' and work_date = '2027-02-01'),
  'somente o lançamento importado permanece no dia');

select test.assert(
  (select (r ->> 'skipped')::int = 1 and (r ->> 'inserted')::int = 1 and (r ->> 'removed')::int = 0
     from (select public.import_schedule_entries($$[
       {"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-02-01","entry_type":"day_off"},
       {"row":"Linha 3","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-02-04","entry_type":"day_off"}
     ]$$::jsonb, 'fill') as r) s),
  'modo preencher ignora dias já lançados');
select test.assert(
  (select entry_type = 'work' from public.schedule_entries
    where employee_id = '30000000-0000-4000-8000-000000000001' and work_date = '2027-02-01'),
  'modo preencher preserva o lançamento existente');

-- -----------------------------------------------------------------------------
-- Tudo ou nada
-- -----------------------------------------------------------------------------
select test.expect_message(
  $$select public.import_schedule_entries('[
    {"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-02-05","entry_type":"work","start_time":"10:00","end_time":"16:00"},
    {"row":"Linha 3","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-02-05","entry_type":"work","start_time":"15:00","end_time":"20:00"}
  ]')$$,
  '23514', 'Linha 3 (05/02/2027): turno sobreposto', 'sobreposição aponta a linha');
select test.expect_message(
  $$select public.import_schedule_entries('[
    {"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-02-06","entry_type":"work","start_time":"10:00","end_time":"16:00"},
    {"row":"Linha 3","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-02-06","entry_type":"day_off"}
  ]')$$,
  '23514', 'incompatível', 'trabalho e folga no mesmo dia rejeitados');
select test.expect_message(
  $$select public.import_schedule_entries('[
    {"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-02-07","entry_type":"work","start_time":"10:00","end_time":"12:00","break_minutes":120}
  ]')$$,
  '23514', 'intervalo deve ser menor', 'intervalo maior que a jornada rejeitado');
select test.expect_message(
  $$select public.import_schedule_entries('[
    {"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-04-05","entry_type":"day_off"},
    {"row":"Linha 3","employee_id":"30000000-0000-4000-8000-000000000002","work_date":"2027-04-06","entry_type":"work","start_time":"10:00","end_time":"10:00"}
  ]')$$,
  '23514', 'Linha 3', 'horário inválido desfaz a importação');
select test.assert(
  (select count(*) = 0 from public.schedule_entries
    where employee_id = '30000000-0000-4000-8000-000000000002'
      and work_date in ('2027-02-05', '2027-02-06', '2027-02-07', '2027-04-05')),
  'importação com erro não grava nenhuma linha');
select test.assert(
  (select count(*) = 0 from public.schedule_periods where start_date >= '2027-04-01'),
  'importação com erro não cria semanas');

reset role;

-- Semana arquivada não recebe importação.
update public.schedule_periods set status = 'archived', published_version = 1, published_at = now()
 where start_date = '2027-03-03';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}', false);
set role authenticated;
select test.expect_message(
  $$select public.import_schedule_entries('[{"row":"Linha 2","employee_id":"30000000-0000-4000-8000-000000000001","work_date":"2027-03-04","entry_type":"day_off"}]')$$,
  '23514', 'arquivada', 'semana arquivada rejeitada');
reset role;

select set_config('request.jwt.claims', '', false);
