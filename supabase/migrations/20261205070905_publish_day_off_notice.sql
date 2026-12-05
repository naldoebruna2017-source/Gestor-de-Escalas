-- =============================================================================
-- Migration 011 — a notificação de publicação informa os dias de Day Off.
--
-- Cada funcionário com login ativo afetado pela publicação recebe a própria
-- notificação; quem tem Day Off na versão publicada vê as datas no texto e em
-- data.day_off_dates. O restante da função é idêntico ao da Migration 005.
-- =============================================================================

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
                case when v_version = 1 then 'disponível' else 'foi alterada — confira seus horários' end)
           || case when cardinality(d.dates) > 0
                   then format(' Seu Day Off: %s.',
                               (select string_agg(to_char(x, 'DD/MM'), ', ' order by x)
                                  from unnest(d.dates) as x))
                   else '' end,
         jsonb_build_object('period_id', v_period.id, 'version', v_version)
           || case when cardinality(d.dates) > 0
                   then jsonb_build_object('day_off_dates', to_jsonb(d.dates))
                   else '{}'::jsonb end
    from unnest(v_affected) as a(employee_id)
    join public.employees emp on emp.id = a.employee_id
    join public.profiles pr on pr.id = emp.profile_id
    cross join lateral (
      select coalesce(array_agg(pe.work_date order by pe.work_date), '{}') as dates
        from public.published_schedule_entries pe
       where pe.period_id = v_period.id
         and pe.employee_id = a.employee_id
         and pe.entry_type = 'bonus_day_off'
    ) d
   where emp.deleted_at is null and pr.is_active;
  get diagnostics v_notified = row_count;

  return jsonb_build_object('version', v_version, 'entries', v_entries, 'notified', v_notified);
end;
$$;

comment on function public.publish_schedule_period(uuid) is
  'Publica o rascunho do período: substitui a versão publicada, incrementa a versão e notifica os funcionários (com as datas de Day Off de cada um).';

revoke all on function public.publish_schedule_period(uuid) from public, anon;
grant execute on function public.publish_schedule_period(uuid) to authenticated, service_role;
