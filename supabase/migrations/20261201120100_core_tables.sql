-- =============================================================================
-- Gestor de Escalas CLT — Migration 002: Tabelas principais
-- -----------------------------------------------------------------------------
-- Departamentos, cargos, funcionários, modelos de turno, períodos de escala,
-- entradas da escala (rascunho), escala publicada, ausências, notificações
-- e trilha de auditoria.
-- =============================================================================

-- =============================================================================
-- DEPARTMENTS
-- =============================================================================
create table public.departments (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(trim(name)) between 1 and 80),
  description  text check (char_length(description) <= 500),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

comment on table public.departments is 'Setores do bar (ex.: salão, cozinha, bar). Exclusão lógica via deleted_at.';

create unique index departments_name_active_key
  on public.departments (lower(trim(name)))
  where deleted_at is null;

-- =============================================================================
-- POSITIONS (cargos)
-- =============================================================================
create table public.positions (
  id             uuid primary key default gen_random_uuid(),
  department_id  uuid references public.departments (id) on delete restrict,
  name           text not null check (char_length(trim(name)) between 1 and 80),
  description    text check (char_length(description) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);

comment on table public.positions is 'Cargos/funções (ex.: garçom, bartender). Exclusão lógica via deleted_at.';

create unique index positions_name_active_key
  on public.positions (lower(trim(name)))
  where deleted_at is null;
create index positions_department_id_idx on public.positions (department_id);

-- =============================================================================
-- EMPLOYEES
-- =============================================================================
create table public.employees (
  id                       uuid primary key default gen_random_uuid(),
  profile_id               uuid references public.profiles (id) on delete set null,
  full_name                text not null check (char_length(trim(full_name)) between 2 and 120),
  display_name             text check (char_length(trim(display_name)) between 1 and 40),
  registration_code        text check (char_length(trim(registration_code)) between 1 and 30),
  email                    text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone                    text check (char_length(phone) <= 20),
  department_id            uuid references public.departments (id) on delete restrict,
  position_id              uuid references public.positions (id) on delete restrict,
  status                   public.employment_status not null default 'active',
  hire_date                date,
  termination_date         date,
  contract_weekly_minutes  integer not null default 2640
                             check (contract_weekly_minutes between 60 and 2640),
  color                    text check (color ~ '^#[0-9a-fA-F]{6}$'),
  notes                    text check (char_length(notes) <= 1000),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  deleted_at               timestamptz,
  constraint employees_termination_after_hire
    check (termination_date is null or hire_date is null or termination_date >= hire_date),
  constraint employees_terminated_requires_date
    check (status <> 'terminated' or termination_date is not null)
);

comment on table public.employees is 'Funcionários do bar. profile_id vincula (opcionalmente) a um login. Exclusão lógica via deleted_at.';
comment on column public.employees.contract_weekly_minutes is 'Carga horária semanal contratual em minutos (máximo 44h = 2640).';
comment on column public.employees.display_name is 'Nome curto exibido na grade da escala.';

create unique index employees_profile_id_active_key
  on public.employees (profile_id)
  where deleted_at is null and profile_id is not null;
create unique index employees_registration_code_active_key
  on public.employees (lower(trim(registration_code)))
  where deleted_at is null and registration_code is not null;
create index employees_department_id_idx on public.employees (department_id);
create index employees_position_id_idx on public.employees (position_id);
create index employees_status_idx on public.employees (status) where deleted_at is null;

-- =============================================================================
-- SHIFT_TEMPLATES (modelos de turno)
-- =============================================================================
create table public.shift_templates (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(trim(name)) between 1 and 60),
  code           text check (char_length(trim(code)) between 1 and 10),
  start_time     time not null,
  end_time       time not null,
  break_minutes  integer not null default 0 check (break_minutes between 0 and 240),
  gross_minutes  integer generated always as (private.shift_duration_minutes(start_time, end_time)) stored,
  is_overnight   boolean generated always as (end_time <= start_time) stored,
  is_special     boolean not null default false,
  color          text check (color ~ '^#[0-9a-fA-F]{6}$'),
  department_id  uuid references public.departments (id) on delete restrict,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  constraint shift_templates_distinct_times check (start_time <> end_time),
  constraint shift_templates_break_lt_duration
    check (break_minutes < private.shift_duration_minutes(start_time, end_time))
);

comment on table public.shift_templates is 'Turnos pré-definidos reutilizáveis. is_overnight indica jornada que atravessa a meia-noite.';
comment on column public.shift_templates.is_special is 'Horário especial (destacado em azul na interface).';

create unique index shift_templates_name_active_key
  on public.shift_templates (lower(trim(name)))
  where deleted_at is null;
create index shift_templates_department_id_idx on public.shift_templates (department_id);

-- =============================================================================
-- SCHEDULE_PERIODS (semana/período de escala)
-- =============================================================================
create table public.schedule_periods (
  id                       uuid primary key default gen_random_uuid(),
  start_date               date not null,
  end_date                 date not null,
  status                   public.schedule_period_status not null default 'draft',
  published_version        integer not null default 0 check (published_version >= 0),
  published_at             timestamptz,
  published_by             uuid references public.profiles (id) on delete set null,
  has_unpublished_changes  boolean not null default false,
  notes                    text check (char_length(notes) <= 1000),
  created_by               uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  deleted_at               timestamptz,
  constraint schedule_periods_valid_range check (end_date >= start_date),
  constraint schedule_periods_max_length check (end_date - start_date <= 31),
  constraint schedule_periods_published_consistency
    check (status = 'draft' or (published_version > 0 and published_at is not null)),
  constraint schedule_periods_no_overlap
    exclude using gist (daterange(start_date, end_date, '[]') with &&)
    where (deleted_at is null)
);

comment on table public.schedule_periods is
  'Período de escala (normalmente uma semana). O rascunho (schedule_entries) é independente da versão publicada (published_schedule_entries).';
comment on column public.schedule_periods.has_unpublished_changes is
  'Verdadeiro quando o rascunho foi alterado após a última publicação.';

create index schedule_periods_start_date_idx on public.schedule_periods (start_date desc) where deleted_at is null;

-- =============================================================================
-- SCHEDULE_ENTRIES (rascunho da escala — visível apenas para gestão)
-- Um registro por funcionário/data/turno. Jornadas podem atravessar a
-- meia-noite: starts_at/ends_at (timestamptz) são calculados por trigger no
-- fuso horário do estabelecimento.
-- =============================================================================
create table public.schedule_entries (
  id                 uuid primary key default gen_random_uuid(),
  period_id          uuid not null references public.schedule_periods (id) on delete cascade,
  employee_id        uuid not null references public.employees (id) on delete restrict,
  work_date          date not null,
  entry_type         public.schedule_entry_type not null default 'work',
  shift_template_id  uuid references public.shift_templates (id) on delete set null,
  start_time         time,
  end_time           time,
  break_minutes      integer not null default 0 check (break_minutes between 0 and 240),
  starts_at          timestamptz,
  ends_at            timestamptz,
  is_overnight       boolean generated always as (end_time <= start_time) stored,
  is_special         boolean not null default false,
  notes              text check (char_length(notes) <= 500),
  created_by         uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  -- Trabalho exige horários; demais tipos (folga, férias…) não possuem horário.
  constraint schedule_entries_times_by_type check (
    (entry_type = 'work'
      and start_time is not null and end_time is not null and start_time <> end_time)
    or
    (entry_type <> 'work'
      and start_time is null and end_time is null
      and shift_template_id is null and break_minutes = 0 and not is_special)
  ),
  constraint schedule_entries_break_lt_duration check (
    entry_type <> 'work' or break_minutes < private.shift_duration_minutes(start_time, end_time)
  ),
  constraint schedule_entries_timestamps check (
    entry_type <> 'work' or (starts_at is not null and ends_at is not null and ends_at > starts_at)
  ),
  -- Um funcionário não pode ter dois turnos de trabalho sobrepostos.
  constraint schedule_entries_no_overlap
    exclude using gist (employee_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
    where (entry_type = 'work')
);

comment on table public.schedule_entries is 'Rascunho editável da escala. Funcionários não têm acesso; veem apenas published_schedule_entries.';
comment on column public.schedule_entries.work_date is 'Data de início da jornada (jornadas noturnas terminam no dia seguinte).';
comment on column public.schedule_entries.is_special is 'Horário especial (destacado em azul).';

-- Apenas um registro de não-trabalho (folga, férias…) por funcionário/dia.
create unique index schedule_entries_one_non_work_per_day
  on public.schedule_entries (employee_id, work_date)
  where entry_type <> 'work';
create index schedule_entries_period_id_idx on public.schedule_entries (period_id);
create index schedule_entries_employee_date_idx on public.schedule_entries (employee_id, work_date);
create index schedule_entries_work_date_idx on public.schedule_entries (work_date);
create index schedule_entries_shift_template_id_idx on public.schedule_entries (shift_template_id);

-- =============================================================================
-- PUBLISHED_SCHEDULE_ENTRIES (versão publicada — somente leitura via API)
-- Preenchida exclusivamente pela rotina de publicação (função SECURITY
-- DEFINER, Fase 2). Permite editar o rascunho sem afetar o que os
-- funcionários já visualizam.
-- =============================================================================
create table public.published_schedule_entries (
  id                 uuid primary key default gen_random_uuid(),
  period_id          uuid not null references public.schedule_periods (id) on delete cascade,
  version            integer not null check (version > 0),
  source_entry_id    uuid,
  employee_id        uuid not null references public.employees (id) on delete restrict,
  work_date          date not null,
  entry_type         public.schedule_entry_type not null,
  shift_template_id  uuid references public.shift_templates (id) on delete set null,
  start_time         time,
  end_time           time,
  break_minutes      integer not null default 0,
  starts_at          timestamptz,
  ends_at            timestamptz,
  is_overnight       boolean generated always as (end_time <= start_time) stored,
  is_special         boolean not null default false,
  notes              text,
  published_at       timestamptz not null default now(),
  published_by       uuid references public.profiles (id) on delete set null
);

comment on table public.published_schedule_entries is
  'Cópia imutável da escala publicada (versão vigente). Escrita apenas por funções do servidor.';
comment on column public.published_schedule_entries.source_entry_id is
  'Id da entrada de rascunho que originou a publicação (sem FK: o rascunho pode mudar).';

create index published_entries_employee_date_idx on public.published_schedule_entries (employee_id, work_date);
create index published_entries_period_id_idx on public.published_schedule_entries (period_id, version);
create index published_entries_shift_template_id_idx on public.published_schedule_entries (shift_template_id);

-- =============================================================================
-- ABSENCES (folgas e ausências planejadas por intervalo de datas)
-- =============================================================================
create table public.absences (
  id             uuid primary key default gen_random_uuid(),
  employee_id    uuid not null references public.employees (id) on delete restrict,
  absence_type   public.absence_type not null,
  start_date     date not null,
  end_date       date not null,
  status         public.absence_status not null default 'pending',
  reason         text check (char_length(reason) <= 1000),
  document_path  text check (char_length(document_path) <= 500),
  requested_by   uuid default auth.uid() references public.profiles (id) on delete set null,
  reviewed_by    uuid references public.profiles (id) on delete set null,
  reviewed_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint absences_valid_range check (end_date >= start_date),
  constraint absences_review_consistency
    check (status not in ('approved', 'rejected') or reviewed_at is not null),
  -- Não pode haver duas ausências ativas sobrepostas para o mesmo funcionário.
  constraint absences_no_overlap
    exclude using gist (employee_id with =, daterange(start_date, end_date, '[]') with &&)
    where (status in ('pending', 'approved'))
);

comment on table public.absences is 'Férias, atestados, faltas, folgas e banco de horas por intervalo de datas. Cancelamento lógico via status.';
comment on column public.absences.document_path is 'Caminho do comprovante (ex.: atestado) no Supabase Storage.';

create index absences_employee_dates_idx on public.absences (employee_id, start_date, end_date);
create index absences_status_idx on public.absences (status);

-- =============================================================================
-- NOTIFICATIONS
-- =============================================================================
create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_id  uuid not null references public.profiles (id) on delete cascade,
  type          public.notification_type not null default 'general',
  title         text not null check (char_length(trim(title)) between 1 and 140),
  body          text check (char_length(body) <= 2000),
  data          jsonb not null default '{}'::jsonb,
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);

create index notifications_recipient_created_idx on public.notifications (recipient_id, created_at desc);
create index notifications_recipient_unread_idx on public.notifications (recipient_id) where read_at is null;

-- =============================================================================
-- AUDIT_LOGS (histórico de alterações — somente inserção por trigger)
-- =============================================================================
create table public.audit_logs (
  id              bigint generated always as identity primary key,
  table_name      text not null,
  record_id       text not null,
  action          public.audit_action not null,
  old_data        jsonb,
  new_data        jsonb,
  changed_fields  text[],
  actor_id        uuid,
  actor_source    text not null,
  created_at      timestamptz not null default now()
);

comment on table public.audit_logs is 'Trilha de auditoria imutável. actor_id sem FK para preservar o histórico mesmo após remoção do usuário.';

create index audit_logs_record_idx on public.audit_logs (table_name, record_id, created_at desc);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_id_idx on public.audit_logs (actor_id);

-- =============================================================================
-- TRIGGERS
-- =============================================================================

-- updated_at --------------------------------------------------------------------
create trigger departments_set_updated_at before update on public.departments
  for each row execute function private.set_updated_at();
create trigger positions_set_updated_at before update on public.positions
  for each row execute function private.set_updated_at();
create trigger employees_set_updated_at before update on public.employees
  for each row execute function private.set_updated_at();
create trigger shift_templates_set_updated_at before update on public.shift_templates
  for each row execute function private.set_updated_at();
create trigger schedule_periods_set_updated_at before update on public.schedule_periods
  for each row execute function private.set_updated_at();
create trigger schedule_entries_set_updated_at before update on public.schedule_entries
  for each row execute function private.set_updated_at();
create trigger absences_set_updated_at before update on public.absences
  for each row execute function private.set_updated_at();

-- Preparação/validação das entradas da escala ----------------------------------
create or replace function private.prepare_schedule_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period  public.schedule_periods%rowtype;
  v_tz      text := private.business_timezone();
begin
  select * into v_period from public.schedule_periods where id = new.period_id;

  if v_period.id is null or v_period.deleted_at is not null then
    raise exception 'Período de escala inexistente ou removido.' using errcode = '23503';
  end if;

  if v_period.status = 'archived' then
    raise exception 'Período de escala arquivado não pode ser alterado.' using errcode = '23514';
  end if;

  if new.work_date < v_period.start_date or new.work_date > v_period.end_date then
    raise exception 'A data % está fora do período da escala (% a %).',
      to_char(new.work_date, 'DD/MM/YYYY'),
      to_char(v_period.start_date, 'DD/MM/YYYY'),
      to_char(v_period.end_date, 'DD/MM/YYYY')
      using errcode = '23514';
  end if;

  if new.entry_type = 'work' and new.start_time is not null and new.end_time is not null then
    -- Converte data local + horário local para instante absoluto.
    new.starts_at := (new.work_date + new.start_time) at time zone v_tz;
    new.ends_at := (
      new.work_date
      + case when new.end_time <= new.start_time then 1 else 0 end
      + new.end_time
    ) at time zone v_tz;
  else
    new.starts_at := null;
    new.ends_at := null;
  end if;

  -- Trabalho e não-trabalho (folga, férias…) não coexistem no mesmo dia.
  if exists (
    select 1 from public.schedule_entries e
    where e.employee_id = new.employee_id
      and e.work_date = new.work_date
      and e.id <> new.id
      and ((new.entry_type = 'work') <> (e.entry_type = 'work'))
  ) then
    raise exception 'O funcionário já possui um lançamento incompatível em %.',
      to_char(new.work_date, 'DD/MM/YYYY')
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    new.updated_by := coalesce((select auth.uid()), new.updated_by);
  end if;

  return new;
end;
$$;

revoke all on function private.prepare_schedule_entry() from public;

create trigger schedule_entries_prepare
  before insert or update on public.schedule_entries
  for each row execute function private.prepare_schedule_entry();

-- Marca o período como "com alterações não publicadas" -------------------------
create or replace function private.mark_period_unpublished_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.schedule_periods p
     set has_unpublished_changes = true
   where p.id in (
       select (case when tg_op = 'DELETE' then old.period_id else new.period_id end)
       union
       select old.period_id where tg_op = 'UPDATE'
     )
     and not p.has_unpublished_changes;
  return null;
end;
$$;

revoke all on function private.mark_period_unpublished_changes() from public;

create trigger schedule_entries_mark_period
  after insert or update or delete on public.schedule_entries
  for each row execute function private.mark_period_unpublished_changes();

-- Auditoria ----------------------------------------------------------------------
create or replace function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old      jsonb;
  v_new      jsonb;
  v_changed  text[];
  v_claims   jsonb;
  v_source   text;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    v_old := to_jsonb(old);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    v_new := to_jsonb(new);
  end if;

  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key)
      into v_changed
      from jsonb_each(v_new) n
     where n.value is distinct from (v_old -> n.key)
       and n.key not in ('updated_at', 'updated_by');

    -- Nada relevante mudou: não registra.
    if v_changed is null then
      return null;
    end if;
  end if;

  v_claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  v_source := coalesce(v_claims ->> 'role', 'database');

  insert into public.audit_logs (
    table_name, record_id, action, old_data, new_data, changed_fields, actor_id, actor_source
  ) values (
    tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id'),
    lower(tg_op)::public.audit_action,
    v_old,
    v_new,
    v_changed,
    (select auth.uid()),
    v_source
  );

  return null;
end;
$$;

revoke all on function private.audit_row_change() from public;

create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function private.audit_row_change();
create trigger business_settings_audit after insert or update or delete on public.business_settings
  for each row execute function private.audit_row_change();
create trigger departments_audit after insert or update or delete on public.departments
  for each row execute function private.audit_row_change();
create trigger positions_audit after insert or update or delete on public.positions
  for each row execute function private.audit_row_change();
create trigger employees_audit after insert or update or delete on public.employees
  for each row execute function private.audit_row_change();
create trigger shift_templates_audit after insert or update or delete on public.shift_templates
  for each row execute function private.audit_row_change();
create trigger schedule_periods_audit after insert or update or delete on public.schedule_periods
  for each row execute function private.audit_row_change();
create trigger schedule_entries_audit after insert or update or delete on public.schedule_entries
  for each row execute function private.audit_row_change();
create trigger absences_audit after insert or update or delete on public.absences
  for each row execute function private.audit_row_change();
