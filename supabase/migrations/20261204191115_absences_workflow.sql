-- =============================================================================
-- Gestor de Escalas CLT — Migration 007: Fluxo de ausências (Fase 4)
-- -----------------------------------------------------------------------------
-- * Revisão (aprovação/recusa) registrada pelo banco: autor e data não podem
--   ser informados pelo cliente.
-- * Notificação ao funcionário quando a ausência é aprovada, recusada ou
--   cancelada.
-- * Comprovantes (atestados) em bucket privado do Supabase Storage:
--   gestão lê e grava; funcionário lê somente os próprios.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Revisão automática
-- -----------------------------------------------------------------------------
create or replace function private.prepare_absence()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status in ('approved', 'rejected') then
      new.reviewed_by := coalesce((select auth.uid()), new.reviewed_by);
      new.reviewed_at := now();
    elsif new.status = 'pending' then
      new.reviewed_by := null;
      new.reviewed_at := null;
    end if;
    -- 'cancelled' preserva a revisão anterior (histórico de quem aprovou).
  elsif tg_op = 'UPDATE' then
    -- Sem mudança de status, a revisão não pode ser alterada pelo cliente.
    new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at;
  end if;
  return new;
end;
$$;

revoke all on function private.prepare_absence() from public;

create trigger absences_prepare
  before insert or update on public.absences
  for each row execute function private.prepare_absence();

-- O comprovante fica na pasta do próprio funcionário: "<employee_id>/...".
alter table public.absences
  add constraint absences_document_path_prefix
  check (document_path is null or document_path like employee_id::text || '/%');

-- -----------------------------------------------------------------------------
-- Notificação ao funcionário
-- -----------------------------------------------------------------------------
create or replace function private.notify_absence_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label  text;
  v_title  text;
begin
  if new.status = 'pending' then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;

  v_label := case new.absence_type
    when 'day_off' then 'Folga'
    when 'vacation' then 'Férias'
    when 'medical_leave' then 'Atestado'
    when 'absence' then 'Falta'
    when 'time_bank' then 'Banco de horas'
  end;

  -- Título uniforme (concordância independe do tipo); o tipo vai no corpo.
  v_title := case new.status
    when 'approved' then 'Ausência aprovada'
    when 'rejected' then 'Ausência recusada'
    when 'cancelled' then 'Ausência cancelada'
  end;

  insert into public.notifications (recipient_id, type, title, body, data)
  select emp.profile_id,
         'absence_updated',
         v_title,
         case when new.start_date = new.end_date
              then format('%s em %s.', v_label, to_char(new.start_date, 'DD/MM/YYYY'))
              else format('%s de %s a %s.', v_label,
                          to_char(new.start_date, 'DD/MM/YYYY'), to_char(new.end_date, 'DD/MM/YYYY'))
         end,
         jsonb_build_object('absence_id', new.id, 'status', new.status)
    from public.employees emp
    join public.profiles pr on pr.id = emp.profile_id
   where emp.id = new.employee_id
     and emp.deleted_at is null
     and pr.is_active;

  return null;
end;
$$;

revoke all on function private.notify_absence_status() from public;

create trigger absences_notify_status
  after insert or update of status on public.absences
  for each row execute function private.notify_absence_status();

-- -----------------------------------------------------------------------------
-- Storage: comprovantes de ausência
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'absence-documents',
  'absence-documents',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "absence-documents: gestão lê"
  on storage.objects for select to authenticated
  using (bucket_id = 'absence-documents' and (select private.is_staff()));

create policy "absence-documents: gestão envia"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'absence-documents' and (select private.is_staff()));

create policy "absence-documents: gestão substitui"
  on storage.objects for update to authenticated
  using (bucket_id = 'absence-documents' and (select private.is_staff()))
  with check (bucket_id = 'absence-documents' and (select private.is_staff()));

create policy "absence-documents: gestão remove"
  on storage.objects for delete to authenticated
  using (bucket_id = 'absence-documents' and (select private.is_staff()));

create policy "absence-documents: funcionário lê os próprios"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'absence-documents'
    and (storage.foldername(name))[1] = (select private.current_employee_id())::text
  );
