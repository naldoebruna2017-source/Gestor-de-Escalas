-- =============================================================================
-- Gestor de Escalas CLT — Migration 009: Importação de escalas por planilha
-- -----------------------------------------------------------------------------
-- import_schedule_entries: grava, em uma única transação, os lançamentos lidos
-- de uma planilha (arquivo ou link) e já validados na pré-visualização.
--
-- * SECURITY INVOKER: inserções e exclusões passam pela RLS, pelos triggers de
--   validação (prepare_schedule_entry) e pela auditoria, com a identidade de
--   quem importa — o histórico registra cada lançamento importado.
-- * Tudo ou nada: qualquer linha inválida desfaz a importação inteira e a
--   mensagem indica a linha da planilha.
-- * Cria automaticamente os períodos (semanas) que ainda não existem,
--   respeitando o início de semana configurado e os períodos já cadastrados.
-- * Grava somente o RASCUNHO; publicar continua sendo uma ação separada.
-- =============================================================================

create or replace function public.import_schedule_entries(
  p_rows jsonb,
  p_mode text default 'replace'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c_max_rows      constant integer := 3000;
  v_week_start    smallint;
  v_count         integer;
  v_row           record;
  v_date          date;
  v_ws            date;
  v_lo            date;
  v_hi            date;
  v_period        public.schedule_periods%rowtype;
  v_period_ids    uuid[] := '{}';
  v_created       integer := 0;
  v_removed       integer := 0;
  v_inserted      integer := 0;
  v_skipped       integer := 0;
  v_state         text;
  v_constraint    text;
  v_message       text;
begin
  if not private.is_staff() then
    raise exception 'Somente a gestão pode importar escalas.' using errcode = '42501';
  end if;

  if p_mode is null or p_mode not in ('replace', 'fill') then
    raise exception 'Modo de importação inválido.' using errcode = '22023';
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'Formato de importação inválido.' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_rows);
  if v_count = 0 then
    raise exception 'Nenhum lançamento para importar.' using errcode = '22023';
  end if;
  if v_count > c_max_rows then
    raise exception 'Importação limitada a % lançamentos por vez.', c_max_rows using errcode = '22023';
  end if;

  -- ---------------------------------------------------------------------------
  -- 1. Normaliza e valida a estrutura de cada linha.
  -- ---------------------------------------------------------------------------
  create temporary table if not exists pg_temp.import_rows (
    ord               integer primary key,
    label             text not null,
    employee_id       uuid not null,
    work_date         date not null,
    entry_type        public.schedule_entry_type not null,
    shift_template_id uuid,
    start_time        time,
    end_time          time,
    break_minutes     integer not null,
    is_special        boolean not null,
    notes             text
  ) on commit drop;
  truncate pg_temp.import_rows;

  for v_row in
    select r.value as item, r.ordinality::integer as ord
      from jsonb_array_elements(p_rows) with ordinality as r(value, ordinality)
  loop
    begin
      if jsonb_typeof(v_row.item) <> 'object' then
        raise exception 'registro inválido' using errcode = '22023';
      end if;
      insert into pg_temp.import_rows values (
        v_row.ord,
        left(coalesce(nullif(trim(v_row.item ->> 'row'), ''), 'Item ' || v_row.ord), 60),
        (v_row.item ->> 'employee_id')::uuid,
        (v_row.item ->> 'work_date')::date,
        (v_row.item ->> 'entry_type')::public.schedule_entry_type,
        nullif(v_row.item ->> 'shift_template_id', '')::uuid,
        nullif(v_row.item ->> 'start_time', '')::time,
        nullif(v_row.item ->> 'end_time', '')::time,
        coalesce((v_row.item ->> 'break_minutes')::integer, 0),
        coalesce((v_row.item ->> 'is_special')::boolean, false),
        nullif(trim(v_row.item ->> 'notes'), '')
      );
    exception
      when others then
        raise exception '%: dados inválidos (funcionário, data, tipo ou horário).',
          coalesce(nullif(trim(v_row.item ->> 'row'), ''), 'Item ' || v_row.ord)
          using errcode = '22023';
    end;
  end loop;

  -- Funcionário inexistente, arquivado ou desligado antes da data.
  select i.label, i.work_date into v_row
    from pg_temp.import_rows i
    left join public.employees e on e.id = i.employee_id
   where e.id is null
      or e.deleted_at is not null
      or (e.status = 'terminated' and (e.termination_date is null or e.termination_date < i.work_date))
   order by i.ord
   limit 1;
  if found then
    raise exception '%: funcionário inexistente, arquivado ou desligado em %.',
      v_row.label, to_char(v_row.work_date, 'DD/MM/YYYY')
      using errcode = '23514';
  end if;

  -- Turno pré-definido inexistente ou removido.
  select i.label into v_row
    from pg_temp.import_rows i
    left join public.shift_templates t on t.id = i.shift_template_id and t.deleted_at is null
   where i.shift_template_id is not null and t.id is null
   order by i.ord
   limit 1;
  if found then
    raise exception '%: turno pré-definido inexistente.', v_row.label using errcode = '23503';
  end if;

  -- ---------------------------------------------------------------------------
  -- 2. Garante um período (semana) para cada data importada.
  -- ---------------------------------------------------------------------------
  select s.week_starts_on into v_week_start from public.business_settings s limit 1;
  v_week_start := coalesce(v_week_start, 1);

  for v_date in select distinct i.work_date from pg_temp.import_rows i order by 1 loop
    select * into v_period
      from public.schedule_periods p
     where p.deleted_at is null and v_date between p.start_date and p.end_date;

    if v_period.id is null then
      v_ws := v_date - ((extract(dow from v_date)::integer - v_week_start + 7) % 7);
      -- Recorta a semana para não invadir períodos já existentes.
      select greatest(v_ws, coalesce(max(p.end_date) + 1, v_ws)) into v_lo
        from public.schedule_periods p
       where p.deleted_at is null and p.end_date < v_date and p.end_date >= v_ws;
      select least(v_ws + 6, coalesce(min(p.start_date) - 1, v_ws + 6)) into v_hi
        from public.schedule_periods p
       where p.deleted_at is null and p.start_date > v_date and p.start_date <= v_ws + 6;

      insert into public.schedule_periods (start_date, end_date)
      values (v_lo, v_hi)
      returning * into v_period;
      v_created := v_created + 1;
    elsif v_period.status = 'archived' then
      raise exception 'A semana de % a % está arquivada e não pode receber lançamentos.',
        to_char(v_period.start_date, 'DD/MM/YYYY'), to_char(v_period.end_date, 'DD/MM/YYYY')
        using errcode = '23514';
    end if;

    if not v_period.id = any (v_period_ids) then
      v_period_ids := v_period_ids || v_period.id;
    end if;
  end loop;

  -- ---------------------------------------------------------------------------
  -- 3. Substitui ou preserva os lançamentos existentes nos mesmos dias.
  -- ---------------------------------------------------------------------------
  if p_mode = 'replace' then
    delete from public.schedule_entries e
     using public.schedule_periods p
     where p.id = e.period_id
       and p.deleted_at is null
       and (e.employee_id, e.work_date) in (select i.employee_id, i.work_date from pg_temp.import_rows i);
    get diagnostics v_removed = row_count;
  else
    delete from pg_temp.import_rows i
     where exists (
       select 1
         from public.schedule_entries e
         join public.schedule_periods p on p.id = e.period_id and p.deleted_at is null
        where e.employee_id = i.employee_id and e.work_date = i.work_date
     );
    get diagnostics v_skipped = row_count;
  end if;

  -- ---------------------------------------------------------------------------
  -- 4. Insere linha a linha para apontar exatamente qual linha falhou.
  -- ---------------------------------------------------------------------------
  for v_row in select * from pg_temp.import_rows order by work_date, ord loop
    begin
      insert into public.schedule_entries (
        period_id, employee_id, work_date, entry_type, shift_template_id,
        start_time, end_time, break_minutes, is_special, notes
      )
      select p.id, v_row.employee_id, v_row.work_date, v_row.entry_type,
             case when v_row.entry_type = 'work' then v_row.shift_template_id end,
             case when v_row.entry_type = 'work' then v_row.start_time end,
             case when v_row.entry_type = 'work' then v_row.end_time end,
             case when v_row.entry_type = 'work' then v_row.break_minutes else 0 end,
             v_row.entry_type = 'work' and v_row.is_special,
             v_row.notes
        from public.schedule_periods p
       where p.deleted_at is null and v_row.work_date between p.start_date and p.end_date;
      v_inserted := v_inserted + 1;
    exception
      when others then
        get stacked diagnostics
          v_state = returned_sqlstate,
          v_constraint = constraint_name,
          v_message = message_text;
        v_message := case
          when v_state = '23P01' then 'turno sobreposto a outro lançamento do funcionário'
          when v_constraint = 'schedule_entries_times_by_type' then 'trabalho exige entrada e saída diferentes'
          when v_constraint = 'schedule_entries_break_lt_duration' then 'o intervalo deve ser menor que a jornada'
          when v_constraint = 'schedule_entries_break_minutes_check' then 'intervalo deve estar entre 0 e 240 minutos'
          when v_constraint = 'schedule_entries_notes_check' then 'observação com mais de 500 caracteres'
          when v_state = '42501' then 'sem permissão para gravar o lançamento'
          else v_message
        end;
        raise exception '% (%): %', v_row.label, to_char(v_row.work_date, 'DD/MM/YYYY'), v_message
          using errcode = case when v_state = '42501' then '42501' else '23514' end;
    end;
  end loop;

  return jsonb_build_object(
    'inserted', v_inserted,
    'removed', v_removed,
    'skipped', v_skipped,
    'periods_created', v_created,
    'period_ids', to_jsonb(v_period_ids)
  );
end;
$$;

comment on function public.import_schedule_entries(jsonb, text) is
  'Importa lançamentos de escala (rascunho) de uma planilha, de forma atômica. Modo replace substitui os dias importados; fill preserva os existentes.';

revoke all on function public.import_schedule_entries(jsonb, text) from public, anon;
grant execute on function public.import_schedule_entries(jsonb, text) to authenticated, service_role;
