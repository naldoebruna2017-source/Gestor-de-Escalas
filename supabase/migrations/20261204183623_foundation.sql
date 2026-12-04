-- =============================================================================
-- Gestor de Escalas CLT — Migration 001: Fundação
-- -----------------------------------------------------------------------------
-- Extensões, schema privado, tipos enumerados, funções utilitárias,
-- perfis de usuário (vinculados ao Supabase Auth) e configurações do negócio.
-- =============================================================================

-- btree_gist permite combinar igualdade (uuid) e sobreposição de intervalos
-- em uma mesma constraint de exclusão (ex.: um funcionário não pode ter dois
-- turnos sobrepostos).
create extension if not exists btree_gist with schema extensions;

-- -----------------------------------------------------------------------------
-- Schema privado: funções auxiliares de segurança e triggers.
-- NÃO é exposto pela API (PostgREST expõe apenas public/graphql_public).
-- -----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Tipos enumerados
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'manager', 'employee');
comment on type public.app_role is
  'admin: controle total; manager: operação diária (escalas, funcionários, ausências); employee: somente os próprios dados.';

create type public.employment_status as enum ('active', 'on_leave', 'terminated');

create type public.schedule_period_status as enum ('draft', 'published', 'archived');
comment on type public.schedule_period_status is
  'draft: nunca publicado; published: possui ao menos uma versão publicada (pode ter alterações pendentes no rascunho); archived: encerrado.';

create type public.schedule_entry_type as enum (
  'work',          -- Trabalho
  'day_off',       -- Folga
  'vacation',      -- Férias
  'medical_leave', -- Atestado
  'absence',       -- Falta
  'time_bank'      -- Banco de horas (folga compensatória)
);

create type public.absence_type as enum (
  'day_off',
  'vacation',
  'medical_leave',
  'absence',
  'time_bank'
);

create type public.absence_status as enum ('pending', 'approved', 'rejected', 'cancelled');

create type public.notification_type as enum (
  'schedule_published',
  'schedule_changed',
  'absence_updated',
  'general'
);

create type public.audit_action as enum ('insert', 'update', 'delete');

-- -----------------------------------------------------------------------------
-- Funções utilitárias
-- -----------------------------------------------------------------------------

-- Atualiza updated_at automaticamente.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Duração bruta (em minutos) entre dois horários, considerando que a jornada
-- atravessa a meia-noite quando o término é menor ou igual ao início.
-- Ex.: 22:00 → 02:00 = 240 minutos.
create or replace function private.shift_duration_minutes(p_start time, p_end time)
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when p_start is null or p_end is null then null
    when p_end > p_start then (extract(epoch from (p_end - p_start)) / 60)::integer
    else (extract(epoch from (p_end - p_start + interval '24 hours')) / 60)::integer
  end;
$$;

grant execute on function private.shift_duration_minutes(time, time) to authenticated, service_role;

-- =============================================================================
-- PROFILES — um registro por usuário do Supabase Auth
-- =============================================================================
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text not null default '' check (char_length(full_name) <= 120),
  role        public.app_role not null default 'employee',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is 'Perfil e papel de acesso de cada usuário autenticado.';
comment on column public.profiles.role is 'Papel de acesso. Somente administradores podem alterar.';

create index profiles_role_idx on public.profiles (role) where is_active;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Funções de autorização (SECURITY DEFINER para evitar recursão de RLS)
-- -----------------------------------------------------------------------------
create or replace function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
    and p.is_active;
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'admin', false);
$$;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role() in ('admin', 'manager'), false);
$$;

revoke all on function private.current_app_role() from public;
revoke all on function private.is_admin() from public;
revoke all on function private.is_staff() from public;
grant execute on function private.current_app_role() to authenticated, service_role;
grant execute on function private.is_admin() to authenticated, service_role;
grant execute on function private.is_staff() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Criação automática de perfil ao cadastrar usuário no Auth.
-- O papel é SEMPRE 'employee': metadados enviados pelo cliente nunca
-- definem privilégios. A promoção é feita por um administrador.
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    left(
      coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
        split_part(coalesce(new.email, ''), '@', 1)
      ),
      120
    )
  );
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- Proteção de privilégios: usuários comuns não alteram papel, status ou email
-- do próprio perfil; o sistema nunca fica sem um administrador ativo.
-- -----------------------------------------------------------------------------
create or replace function private.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_privileged_change boolean;
begin
  v_privileged_change :=
       new.id is distinct from old.id
    or new.role is distinct from old.role
    or new.is_active is distinct from old.is_active
    or new.email is distinct from old.email;

  -- Requisições via API chegam com o papel de banco 'authenticated'.
  -- Operações administrativas diretas (SQL editor / service_role) não passam por aqui.
  if v_privileged_change
     and current_setting('role', true) = 'authenticated'
     and not private.is_admin() then
    raise exception 'Somente administradores podem alterar papel, status ou email de usuários.'
      using errcode = '42501';
  end if;

  if old.role = 'admin' and old.is_active
     and (new.role <> 'admin' or not new.is_active)
     and not exists (
       select 1 from public.profiles p
       where p.role = 'admin' and p.is_active and p.id <> old.id
     ) then
    raise exception 'Não é possível remover o último administrador ativo.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function private.protect_profile_privileges() from public;

create trigger profiles_protect_privileges
  before update on public.profiles
  for each row execute function private.protect_profile_privileges();

-- =============================================================================
-- BUSINESS_SETTINGS — configuração única do estabelecimento (singleton)
-- Valores padrão baseados na CLT.
-- =============================================================================
create table public.business_settings (
  id                              smallint primary key default 1 check (id = 1),
  business_name                   text not null default 'Estabelecimento'
                                    check (char_length(trim(business_name)) between 1 and 120),
  timezone                        text not null default 'America/Sao_Paulo',
  week_starts_on                  smallint not null default 1 check (week_starts_on between 0 and 6),
  night_period_start              time not null default '22:00',
  night_period_end                time not null default '05:00',
  max_daily_work_minutes          integer not null default 600
                                    check (max_daily_work_minutes between 60 and 1440),
  standard_daily_work_minutes     integer not null default 480
                                    check (standard_daily_work_minutes between 60 and 1440),
  standard_weekly_work_minutes    integer not null default 2640
                                    check (standard_weekly_work_minutes between 60 and 10080),
  min_rest_between_shifts_minutes integer not null default 660
                                    check (min_rest_between_shifts_minutes between 0 and 1440),
  break_required_after_minutes    integer not null default 360
                                    check (break_required_after_minutes between 0 and 1440),
  min_break_minutes               integer not null default 60
                                    check (min_break_minutes between 0 and 240),
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now(),
  updated_by                      uuid references public.profiles (id) on delete set null,
  check (standard_daily_work_minutes <= max_daily_work_minutes)
);

comment on table public.business_settings is 'Configuração única do bar (linha id = 1).';
comment on column public.business_settings.week_starts_on is '0 = domingo … 6 = sábado.';
comment on column public.business_settings.night_period_start is 'Início do período noturno (CLT art. 73: 22h).';
comment on column public.business_settings.night_period_end is 'Fim do período noturno (CLT art. 73: 5h).';
comment on column public.business_settings.max_daily_work_minutes is 'Limite diário incluindo horas extras (CLT art. 59: 8h + 2h).';
comment on column public.business_settings.standard_weekly_work_minutes is 'Jornada semanal padrão (CF art. 7º, XIII: 44h).';
comment on column public.business_settings.min_rest_between_shifts_minutes is 'Descanso mínimo entre jornadas (CLT art. 66: 11h).';
comment on column public.business_settings.break_required_after_minutes is 'Jornada a partir da qual o intervalo mínimo é obrigatório (CLT art. 71: 6h).';

create or replace function private.validate_business_settings()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Garante que o fuso horário é um identificador IANA válido.
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Fuso horário inválido: %', new.timezone using errcode = '22023';
  end if;
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  return new;
end;
$$;

create trigger business_settings_validate
  before insert or update on public.business_settings
  for each row execute function private.validate_business_settings();

create trigger business_settings_set_updated_at
  before update on public.business_settings
  for each row execute function private.set_updated_at();

insert into public.business_settings (id) values (1);

-- Fuso horário configurado (usado para converter data + horário em timestamptz).
create or replace function private.business_timezone()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select bs.timezone from public.business_settings bs where bs.id = 1),
    'America/Sao_Paulo'
  );
$$;

revoke all on function private.business_timezone() from public;
grant execute on function private.business_timezone() to authenticated, service_role;
