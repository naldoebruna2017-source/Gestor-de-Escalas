-- =============================================================================
-- Gestor de Escalas CLT — Migration 003: Privilégios e Row Level Security
-- -----------------------------------------------------------------------------
-- Modelo de acesso:
--   admin    → controle total.
--   manager  → operação diária (funcionários, turnos, escalas, ausências).
--   employee → somente os próprios dados autorizados (perfil, cadastro,
--              escala PUBLICADA, ausências e notificações).
--   anon     → nenhum acesso a dados.
--
-- Defesa em profundidade: privilégios de tabela (GRANT) restringem as
-- operações possíveis; políticas RLS restringem as linhas.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Funcionário vinculado ao usuário autenticado.
-- -----------------------------------------------------------------------------
create or replace function private.current_employee_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.id
  from public.employees e
  join public.profiles p on p.id = e.profile_id
  where e.profile_id = (select auth.uid())
    and e.deleted_at is null
    and p.is_active
  limit 1;
$$;

revoke all on function private.current_employee_id() from public;
grant execute on function private.current_employee_id() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Privilégios de tabela
-- O Supabase concede privilégios amplos por padrão em public; aqui eles são
-- revogados e concedidos explicitamente, tabela a tabela.
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;

grant select, update                         on public.profiles                   to authenticated;
grant select, update                         on public.business_settings          to authenticated;
grant select, insert, update, delete         on public.departments                to authenticated;
grant select, insert, update, delete         on public.positions                  to authenticated;
grant select, insert, update, delete         on public.employees                  to authenticated;
grant select, insert, update, delete         on public.shift_templates            to authenticated;
grant select, insert, update, delete         on public.schedule_periods           to authenticated;
grant select, insert, update, delete         on public.schedule_entries           to authenticated;
grant select                                 on public.published_schedule_entries to authenticated;
grant select, insert, update, delete         on public.absences                   to authenticated;
grant select, insert, delete                 on public.notifications              to authenticated;
grant update (read_at)                       on public.notifications              to authenticated;
grant select                                 on public.audit_logs                 to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- -----------------------------------------------------------------------------
-- Habilita RLS em todas as tabelas
-- -----------------------------------------------------------------------------
alter table public.profiles                   enable row level security;
alter table public.business_settings          enable row level security;
alter table public.departments                enable row level security;
alter table public.positions                  enable row level security;
alter table public.employees                  enable row level security;
alter table public.shift_templates            enable row level security;
alter table public.schedule_periods           enable row level security;
alter table public.schedule_entries           enable row level security;
alter table public.published_schedule_entries enable row level security;
alter table public.absences                   enable row level security;
alter table public.notifications              enable row level security;
alter table public.audit_logs                 enable row level security;

-- =============================================================================
-- PROFILES
-- =============================================================================
create policy "profiles: próprio perfil ou gestão podem ler"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));

-- Colunas privilegiadas (role, is_active, email) são protegidas por trigger.
create policy "profiles: próprio perfil ou admin podem atualizar"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

-- =============================================================================
-- BUSINESS_SETTINGS
-- =============================================================================
create policy "business_settings: autenticados ativos podem ler"
  on public.business_settings for select to authenticated
  using ((select private.current_app_role()) is not null);

create policy "business_settings: somente admin altera"
  on public.business_settings for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- =============================================================================
-- DEPARTMENTS / POSITIONS / SHIFT_TEMPLATES (cadastros de apoio)
-- Funcionários enxergam apenas registros ativos; gestão enxerga todos.
-- =============================================================================
create policy "departments: leitura"
  on public.departments for select to authenticated
  using ((select private.is_staff()) or (deleted_at is null and (select private.current_app_role()) is not null));
create policy "departments: gestão insere"
  on public.departments for insert to authenticated
  with check ((select private.is_staff()));
create policy "departments: gestão atualiza"
  on public.departments for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "departments: admin exclui"
  on public.departments for delete to authenticated
  using ((select private.is_admin()));

create policy "positions: leitura"
  on public.positions for select to authenticated
  using ((select private.is_staff()) or (deleted_at is null and (select private.current_app_role()) is not null));
create policy "positions: gestão insere"
  on public.positions for insert to authenticated
  with check ((select private.is_staff()));
create policy "positions: gestão atualiza"
  on public.positions for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "positions: admin exclui"
  on public.positions for delete to authenticated
  using ((select private.is_admin()));

create policy "shift_templates: leitura"
  on public.shift_templates for select to authenticated
  using ((select private.is_staff()) or (deleted_at is null and (select private.current_app_role()) is not null));
create policy "shift_templates: gestão insere"
  on public.shift_templates for insert to authenticated
  with check ((select private.is_staff()));
create policy "shift_templates: gestão atualiza"
  on public.shift_templates for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "shift_templates: admin exclui"
  on public.shift_templates for delete to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- EMPLOYEES
-- =============================================================================
create policy "employees: gestão ou o próprio funcionário leem"
  on public.employees for select to authenticated
  using ((select private.is_staff()) or id = (select private.current_employee_id()));
create policy "employees: gestão insere"
  on public.employees for insert to authenticated
  with check ((select private.is_staff()));
create policy "employees: gestão atualiza"
  on public.employees for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "employees: admin exclui"
  on public.employees for delete to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- SCHEDULE_PERIODS
-- Funcionários veem apenas períodos já publicados (metadados).
-- =============================================================================
create policy "schedule_periods: leitura"
  on public.schedule_periods for select to authenticated
  using (
    (select private.is_staff())
    or (
      deleted_at is null
      and status in ('published', 'archived')
      and (select private.current_employee_id()) is not null
    )
  );
create policy "schedule_periods: gestão insere"
  on public.schedule_periods for insert to authenticated
  with check ((select private.is_staff()));
create policy "schedule_periods: gestão atualiza"
  on public.schedule_periods for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "schedule_periods: admin exclui"
  on public.schedule_periods for delete to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- SCHEDULE_ENTRIES (rascunho) — exclusivo da gestão
-- =============================================================================
create policy "schedule_entries: gestão lê"
  on public.schedule_entries for select to authenticated
  using ((select private.is_staff()));
create policy "schedule_entries: gestão insere"
  on public.schedule_entries for insert to authenticated
  with check ((select private.is_staff()));
create policy "schedule_entries: gestão atualiza"
  on public.schedule_entries for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "schedule_entries: gestão exclui"
  on public.schedule_entries for delete to authenticated
  using ((select private.is_staff()));

-- =============================================================================
-- PUBLISHED_SCHEDULE_ENTRIES — somente leitura
-- =============================================================================
create policy "published_schedule_entries: gestão ou o próprio funcionário leem"
  on public.published_schedule_entries for select to authenticated
  using ((select private.is_staff()) or employee_id = (select private.current_employee_id()));

-- =============================================================================
-- ABSENCES
-- =============================================================================
create policy "absences: gestão ou o próprio funcionário leem"
  on public.absences for select to authenticated
  using ((select private.is_staff()) or employee_id = (select private.current_employee_id()));
create policy "absences: gestão insere"
  on public.absences for insert to authenticated
  with check ((select private.is_staff()));
create policy "absences: gestão atualiza"
  on public.absences for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "absences: admin exclui"
  on public.absences for delete to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- NOTIFICATIONS
-- =============================================================================
create policy "notifications: destinatário lê"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy "notifications: gestão cria"
  on public.notifications for insert to authenticated
  with check ((select private.is_staff()));
-- Atualização limitada à coluna read_at por privilégio de coluna.
create policy "notifications: destinatário marca como lida"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));
create policy "notifications: destinatário exclui"
  on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));

-- =============================================================================
-- AUDIT_LOGS — leitura pela gestão; escrita somente via trigger
-- =============================================================================
create policy "audit_logs: gestão lê"
  on public.audit_logs for select to authenticated
  using ((select private.is_staff()));
