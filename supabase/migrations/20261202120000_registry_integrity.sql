-- =============================================================================
-- Gestor de Escalas CLT — Migration 004: Integridade dos cadastros (Fase 2)
-- -----------------------------------------------------------------------------
-- * Troca obrigatória de senha (contas criadas com senha temporária).
-- * Consistência entre funcionário, setor e cargo.
-- * Bloqueio de arquivamento de cadastros em uso.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- PROFILES: troca obrigatória de senha
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column must_change_password boolean not null default false;

comment on column public.profiles.must_change_password is
  'Verdadeiro quando o usuário recebeu senha temporária e deve defini-la no próximo acesso. '
  'O próprio usuário só pode desligar a flag; ligá-la exige administrador.';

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
    or new.email is distinct from old.email
    -- Ligar a troca obrigatória é privilegiado; desligá-la (após trocar a senha) não.
    or (new.must_change_password and not old.must_change_password);

  -- Requisições via API chegam com o papel de banco 'authenticated'.
  -- Operações administrativas (SQL editor / service_role) não passam por aqui.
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

-- -----------------------------------------------------------------------------
-- EMPLOYEES: setor/cargo ativos e consistentes
-- -----------------------------------------------------------------------------
create or replace function private.validate_employee_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_position_department uuid;
  v_position_deleted    timestamptz;
begin
  -- Registros arquivados não validam referências (preserva histórico).
  if new.deleted_at is not null then
    return new;
  end if;

  if new.department_id is not null
     and (tg_op = 'INSERT' or new.department_id is distinct from old.department_id or old.deleted_at is not null)
     and exists (select 1 from public.departments d where d.id = new.department_id and d.deleted_at is not null) then
    raise exception 'O setor selecionado está arquivado.' using errcode = '23514';
  end if;

  if new.position_id is not null then
    select p.department_id, p.deleted_at
      into v_position_department, v_position_deleted
      from public.positions p
     where p.id = new.position_id;

    if v_position_deleted is not null
       and (tg_op = 'INSERT' or new.position_id is distinct from old.position_id or old.deleted_at is not null) then
      raise exception 'O cargo selecionado está arquivado.' using errcode = '23514';
    end if;

    if v_position_department is not null
       and new.department_id is not null
       and v_position_department <> new.department_id then
      raise exception 'O cargo selecionado não pertence ao setor do funcionário.' using errcode = '23514';
    end if;
  end if;

  if new.profile_id is not null
     and (tg_op = 'INSERT' or new.profile_id is distinct from old.profile_id)
     and not exists (select 1 from public.profiles pr where pr.id = new.profile_id) then
    raise exception 'Usuário vinculado inexistente.' using errcode = '23503';
  end if;

  return new;
end;
$$;

revoke all on function private.validate_employee_assignment() from public;

create trigger employees_validate_assignment
  before insert or update on public.employees
  for each row execute function private.validate_employee_assignment();

-- -----------------------------------------------------------------------------
-- POSITIONS / SHIFT_TEMPLATES: setor ativo
-- -----------------------------------------------------------------------------
create or replace function private.validate_department_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deleted_at is null
     and new.department_id is not null
     and (tg_op = 'INSERT' or new.department_id is distinct from old.department_id or old.deleted_at is not null)
     and exists (select 1 from public.departments d where d.id = new.department_id and d.deleted_at is not null) then
    raise exception 'O setor selecionado está arquivado.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.validate_department_reference() from public;

create trigger positions_validate_department
  before insert or update on public.positions
  for each row execute function private.validate_department_reference();

create trigger shift_templates_validate_department
  before insert or update on public.shift_templates
  for each row execute function private.validate_department_reference();

-- -----------------------------------------------------------------------------
-- Arquivamento: setores e cargos em uso não podem ser arquivados
-- -----------------------------------------------------------------------------
create or replace function private.prevent_archiving_in_use()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if old.deleted_at is not null or new.deleted_at is null then
    return new;
  end if;

  if tg_table_name = 'departments' then
    select count(*) into v_count from public.employees e
     where e.department_id = old.id and e.deleted_at is null;
    if v_count > 0 then
      raise exception 'Setor em uso por % funcionário(s) ativo(s). Remaneje-os antes de arquivar.', v_count
        using errcode = '23514';
    end if;

    select count(*) into v_count from public.positions p
     where p.department_id = old.id and p.deleted_at is null;
    if v_count > 0 then
      raise exception 'Setor possui % cargo(s) ativo(s). Arquive ou remaneje os cargos antes.', v_count
        using errcode = '23514';
    end if;

    select count(*) into v_count from public.shift_templates t
     where t.department_id = old.id and t.deleted_at is null;
    if v_count > 0 then
      raise exception 'Setor possui % turno(s) ativo(s). Arquive ou remaneje os turnos antes.', v_count
        using errcode = '23514';
    end if;

  elsif tg_table_name = 'positions' then
    select count(*) into v_count from public.employees e
     where e.position_id = old.id and e.deleted_at is null;
    if v_count > 0 then
      raise exception 'Cargo em uso por % funcionário(s) ativo(s). Remaneje-os antes de arquivar.', v_count
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.prevent_archiving_in_use() from public;

create trigger departments_prevent_archiving_in_use
  before update of deleted_at on public.departments
  for each row execute function private.prevent_archiving_in_use();

create trigger positions_prevent_archiving_in_use
  before update of deleted_at on public.positions
  for each row execute function private.prevent_archiving_in_use();

-- Mudar o setor de um cargo exige que seus funcionários estejam no mesmo setor.
create or replace function private.validate_position_department_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.department_id is not null
     and new.department_id is distinct from old.department_id
     and exists (
       select 1 from public.employees e
        where e.position_id = new.id
          and e.deleted_at is null
          and e.department_id is not null
          and e.department_id <> new.department_id
     ) then
    raise exception 'Há funcionários deste cargo em outro setor. Ajuste-os antes de mudar o setor do cargo.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.validate_position_department_change() from public;

create trigger positions_validate_department_change
  before update of department_id on public.positions
  for each row execute function private.validate_position_department_change();
