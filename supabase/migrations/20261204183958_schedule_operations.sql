-- =============================================================================
-- Gestor de Escalas CLT — Migration 005: Operações da escala (Fase 3)
-- -----------------------------------------------------------------------------
-- * copy_schedule_period: copia uma semana para outra (editar só as diferenças).
-- * publish_schedule_period: publica o rascunho de forma atômica e versionada.
-- * get_schedule_period_history: histórico de alterações de um período.
-- =============================================================================

-- Índice para consultar o histórico das entradas de um período.
create index audit_logs_schedule_entries_period_idx
  on public.audit_logs ((coalesce(new_data ->> 'period_id', old_data ->> 'period_id')), created_at desc)
  where table_name = 'schedule_entries';

-- -----------------------------------------------------------------------------
-- COPIAR SEMANA
-- SECURITY INVOKER: as inserções passam pela RLS e pelos triggers normais
-- (validação, auditoria) com a identidade de quem executa.
-- -----------------------------------------------------------------------------
create or replace function public.copy_schedule_period(
  p_source_period_id uuid,
  p_target_period_id uuid,
  p_replace boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_source   public.schedule_periods%rowtype;
  v_target   public.schedule_periods%rowtype;
  v_offset   integer;
  v_entry    record;
  v_copied   integer := 0;
  v_skipped  jsonb := '[]'::jsonb;
  v_removed  integer := 0;
  v_new_date date;
begin
  if not private.is_staff() then
    raise exception 'Somente a gestão pode copiar escalas.' using errcode = '42501';
  end if;

  if p_source_period_id = p_target_period_id then
    raise exception 'Escolha uma semana de origem diferente da semana de destino.' using errcode = '22023';
  end if;

  select * into v_source from public.schedule_periods where id = p_source_period_id and deleted_at is null;
  select * into v_target from public.schedule_periods where id = p_target_period_id and deleted_at is null
    for update;

  if v_source.id is null or v_target.id is null then
    raise exception 'Período de origem ou destino inexistente.' using errcode = 'P0002';
  end if;
  if v_target.status = 'archived' then
    raise exception 'O período de destino está arquivado.' using errcode = '23514';
  end if;

  if exists (select 1 from public.schedule_entries e where e.period_id = v_target.id) then
    if not p_replace then
      raise exception 'A semana de destino já possui lançamentos. Confirme a substituição para continuar.'
        using errcode = '23514';
    end if;
    delete from public.schedule_entries e where e.period_id = v_target.id;
    get diagnostics v_removed = row_count;
  end if;

  v_offset := v_target.start_date - v_source.start_date;

  for v_entry in
    select e.*, emp.full_name as employee_name, emp.status as employee_status,
           emp.deleted_at as employee_deleted_at, emp.termination_date
      from public.schedule_entries e
      join public.employees emp on emp.id = e.employee_id
     where e.period_id = v_source.id
     order by e.work_date, e.start_time nulls first
  loop
    v_new_date := v_entry.work_date + v_offset;

    if v_new_date > v_target.end_date then
      continue; -- origem mais longa que o destino
    end if;

    if v_entry.employee_deleted_at is not null
       or (v_entry.employee_status = 'terminated'
           and (v_entry.termination_date is null or v_entry.termination_date < v_new_date)) then
      v_skipped := v_skipped || jsonb_build_object(
        'employee', v_entry.employee_name, 'date', v_new_date, 'reason', 'Funcionário desligado ou arquivado');
      continue;
    end if;

    begin
      insert into public.schedule_entries (
        period_id, employee_id, work_date, entry_type, shift_template_id,
        start_time, end_time, break_minutes, is_special, notes
      ) values (
        v_target.id, v_entry.employee_id, v_new_date, v_entry.entry_type, v_entry.shift_template_id,
        v_entry.start_time, v_entry.end_time, v_entry.break_minutes, v_entry.is_special, v_entry.notes
      );
      v_copied := v_copied + 1;
    exception
      when exclusion_violation or unique_violation or check_violation then
        -- Conflito com lançamento existente (ex.: turno noturno da semana anterior).
        v_skipped := v_skipped || jsonb_build_object(
          'employee', v_entry.employee_name, 'date', v_new_date, 'reason', 'Conflito com lançamento existente');
    end;
  end loop;

  return jsonb_build_object('copied', v_copied, 'removed', v_removed, 'skipped', v_skipped);
end;
$$;

comment on function public.copy_schedule_period(uuid, uuid, boolean) is
  'Copia os lançamentos de um período para outro, deslocando as datas. Ignora funcionários desligados/arquivados e conflitos.';

-- -----------------------------------------------------------------------------
-- PUBLICAR
-- SECURITY DEFINER: published_schedule_entries e notifications não são
-- graváveis pela API. A autorização é verificada explicitamente.
-- -----------------------------------------------------------------------------
create or replace function public.publish_schedule_period(p_period_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period    public.schedule_periods%rowtype;
  v_version   integer;
  v_entries   integer;
  v_notified  integer := 0;
  v_actor     uuid := (select auth.uid());
  v_affected  uuid[];
begin
  if not private.is_staff() then
    raise exception 'Somente a gestão pode publicar escalas.' using errcode = '42501';
  end if;

  select * into v_period from public.schedule_periods
   where id = p_period_id and deleted_at is null
   for update;

  if v_period.id is null then
    raise exception 'Período de escala inexistente.' using errcode = 'P0002';
  end if;
  if v_period.status = 'archived' then
    raise exception 'Período arquivado não pode ser publicado.' using errcode = '23514';
  end if;

  select count(*) into v_entries from public.schedule_entries where period_id = v_period.id;
  if v_entries = 0 then
    raise exception 'A escala está vazia. Adicione lançamentos antes de publicar.' using errcode = '23514';
  end if;

  if v_period.published_version > 0 and not v_period.has_unpublished_changes then
    raise exception 'Não há alterações desde a última publicação.' using errcode = '23514';
  end if;

  v_version := v_period.published_version + 1;

  -- Funcionários afetados: os da nova versão e os que constavam na anterior.
  select coalesce(array_agg(distinct s.employee_id), '{}')
    into v_affected
    from (
      select employee_id from public.schedule_entries where period_id = v_period.id
      union
      select employee_id from public.published_schedule_entries where period_id = v_period.id
    ) s;

  delete from public.published_schedule_entries where period_id = v_period.id;

  insert into public.published_schedule_entries (
    period_id, version, source_entry_id, employee_id, work_date, entry_type, shift_template_id,
    start_time, end_time, break_minutes, starts_at, ends_at, is_special, notes, published_at, published_by
  )
  select e.period_id, v_version, e.id, e.employee_id, e.work_date, e.entry_type, e.shift_template_id,
         e.start_time, e.end_time, e.break_minutes, e.starts_at, e.ends_at, e.is_special, e.notes,
         now(), v_actor
    from public.schedule_entries e
   where e.period_id = v_period.id;

  update public.schedule_periods
     set status = 'published',
         published_version = v_version,
         published_at = now(),
         published_by = v_actor,
         has_unpublished_changes = false
   where id = v_period.id;

  insert into public.notifications (recipient_id, type, title, body, data)
  select emp.profile_id,
         case when v_version = 1 then 'schedule_published'::public.notification_type
              else 'schedule_changed'::public.notification_type end,
         case when v_version = 1 then 'Escala publicada' else 'Escala atualizada' end,
         format('Escala de %s a %s %s.',
                to_char(v_period.start_date, 'DD/MM/YYYY'),
                to_char(v_period.end_date, 'DD/MM/YYYY'),
                case when v_version = 1 then 'disponível' else 'foi alterada — confira seus horários' end),
         jsonb_build_object('period_id', v_period.id, 'version', v_version)
    from unnest(v_affected) as a(employee_id)
    join public.employees emp on emp.id = a.employee_id
    join public.profiles pr on pr.id = emp.profile_id
   where emp.deleted_at is null and pr.is_active;
  get diagnostics v_notified = row_count;

  return jsonb_build_object('version', v_version, 'entries', v_entries, 'notified', v_notified);
end;
$$;

comment on function public.publish_schedule_period(uuid) is
  'Publica o rascunho do período: substitui a versão publicada, incrementa a versão e notifica os funcionários.';

-- -----------------------------------------------------------------------------
-- HISTÓRICO
-- SECURITY INVOKER: a RLS de audit_logs (somente gestão) se aplica.
-- -----------------------------------------------------------------------------
create or replace function public.get_schedule_period_history(p_period_id uuid, p_limit integer default 200)
returns table (
  id              bigint,
  table_name      text,
  action          public.audit_action,
  changed_fields  text[],
  old_data        jsonb,
  new_data        jsonb,
  actor_id        uuid,
  actor_name      text,
  employee_name   text,
  created_at      timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id, a.table_name, a.action, a.changed_fields, a.old_data, a.new_data, a.actor_id,
         coalesce(nullif(p.full_name, ''), p.email, 'Sistema') as actor_name,
         emp.full_name as employee_name,
         a.created_at
    from public.audit_logs a
    left join public.profiles p on p.id = a.actor_id
    left join public.employees emp
      on emp.id = coalesce(a.new_data ->> 'employee_id', a.old_data ->> 'employee_id')::uuid
   where (a.table_name = 'schedule_entries'
          and coalesce(a.new_data ->> 'period_id', a.old_data ->> 'period_id') = p_period_id::text)
      or (a.table_name = 'schedule_periods' and a.record_id = p_period_id::text)
   order by a.created_at desc, a.id desc
   limit least(greatest(coalesce(p_limit, 200), 1), 500);
$$;

comment on function public.get_schedule_period_history(uuid, integer) is
  'Histórico de alterações de um período de escala (lançamentos e publicações), com autor.';

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
revoke all on function public.copy_schedule_period(uuid, uuid, boolean) from public, anon;
revoke all on function public.publish_schedule_period(uuid) from public, anon;
revoke all on function public.get_schedule_period_history(uuid, integer) from public, anon;
grant execute on function public.copy_schedule_period(uuid, uuid, boolean) to authenticated, service_role;
grant execute on function public.publish_schedule_period(uuid) to authenticated, service_role;
grant execute on function public.get_schedule_period_history(uuid, integer) to authenticated, service_role;
