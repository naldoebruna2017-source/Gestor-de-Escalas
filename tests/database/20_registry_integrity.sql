-- =============================================================================
-- Testes da Migration 004 — integridade dos cadastros e troca obrigatória de senha.
-- Reutiliza o schema `test` criado em 10_security_and_integrity.sql.
-- =============================================================================

-- Novo gerente ativo para estes testes.
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000005', 'gerente2@teste.local');
update public.profiles set role = 'manager' where id = '00000000-0000-4000-8000-000000000005';

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}', false);
set role authenticated;

insert into public.departments (id, name) values
  ('11000000-0000-4000-8000-000000000001', 'Cozinha'),
  ('11000000-0000-4000-8000-000000000002', 'Bar');
insert into public.positions (id, department_id, name) values
  ('21000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000001', 'Cozinheiro'),
  ('21000000-0000-4000-8000-000000000002', '11000000-0000-4000-8000-000000000002', 'Bartender');

-- Cargo e setor precisam ser consistentes.
select test.expect_error(
  $$insert into public.employees (full_name, department_id, position_id)
    values ('Inconsistente', '11000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000002')$$,
  '23514', 'cargo de outro setor rejeitado');

insert into public.employees (id, full_name, department_id, position_id)
  values ('31000000-0000-4000-8000-000000000001', 'Cozinheiro Teste',
          '11000000-0000-4000-8000-000000000001', '21000000-0000-4000-8000-000000000001');

-- Arquivamento bloqueado enquanto houver uso.
select test.expect_error(
  $$update public.positions set deleted_at = now() where id = '21000000-0000-4000-8000-000000000001'$$,
  '23514', 'cargo em uso não pode ser arquivado');
select test.expect_error(
  $$update public.departments set deleted_at = now() where id = '11000000-0000-4000-8000-000000000001'$$,
  '23514', 'setor em uso não pode ser arquivado');
select test.expect_error(
  $$update public.positions set department_id = '11000000-0000-4000-8000-000000000002' where id = '21000000-0000-4000-8000-000000000001'$$,
  '23514', 'mudança de setor do cargo com funcionários em outro setor rejeitada');

-- Setor sem uso pode ser arquivado (após arquivar o cargo sem funcionários).
update public.positions set deleted_at = now() where id = '21000000-0000-4000-8000-000000000002';
select test.assert(
  test.affected_rows($$update public.departments set deleted_at = now() where id = '11000000-0000-4000-8000-000000000002'$$) = 1,
  'setor sem uso pode ser arquivado');

-- Referências arquivadas não podem ser atribuídas.
select test.expect_error(
  $$insert into public.employees (full_name, department_id) values ('Setor arquivado', '11000000-0000-4000-8000-000000000002')$$,
  '23514', 'setor arquivado não pode ser atribuído');
select test.expect_error(
  $$update public.employees set position_id = '21000000-0000-4000-8000-000000000002', department_id = null
     where id = '31000000-0000-4000-8000-000000000001'$$,
  '23514', 'cargo arquivado não pode ser atribuído');
select test.expect_error(
  $$insert into public.positions (department_id, name) values ('11000000-0000-4000-8000-000000000002', 'Barback')$$,
  '23514', 'cargo não pode ser criado em setor arquivado');
select test.expect_error(
  $$insert into public.shift_templates (name, start_time, end_time, department_id)
    values ('Turno bar', '18:00', '02:00', '11000000-0000-4000-8000-000000000002')$$,
  '23514', 'turno não pode usar setor arquivado');

-- Arquivar funcionário libera o cargo; restaurar valida novamente.
update public.employees set deleted_at = now() where id = '31000000-0000-4000-8000-000000000001';
select test.assert(
  test.affected_rows($$update public.positions set deleted_at = now() where id = '21000000-0000-4000-8000-000000000001'$$) = 1,
  'cargo sem funcionários ativos pode ser arquivado');
select test.expect_error(
  $$update public.employees set deleted_at = null where id = '31000000-0000-4000-8000-000000000001'$$,
  '23514', 'restaurar funcionário com cargo arquivado exige ajuste do cargo');
select test.assert(
  test.affected_rows($$update public.employees set deleted_at = null, position_id = null where id = '31000000-0000-4000-8000-000000000001'$$) = 1,
  'funcionário restaurado após remover cargo arquivado');

-- Gerente não liga troca obrigatória de senha de ninguém.
select test.expect_error(
  $$update public.profiles set must_change_password = true where id = '00000000-0000-4000-8000-000000000005'$$,
  '42501', 'gerente não liga troca obrigatória de senha');
reset role;

-- Criação administrativa (service_role / SQL) pode ligar a flag.
update public.profiles set must_change_password = true where id = '00000000-0000-4000-8000-000000000004';

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select must_change_password from public.profiles where id = '00000000-0000-4000-8000-000000000004'),
  'usuário vê a exigência de troca de senha');
select test.assert(
  test.affected_rows($$update public.profiles set must_change_password = false where id = '00000000-0000-4000-8000-000000000004'$$) = 1,
  'usuário desliga a flag após trocar a senha');
select test.expect_error(
  $$update public.profiles set must_change_password = true where id = '00000000-0000-4000-8000-000000000004'$$,
  '42501', 'usuário não religa a flag');
reset role;

-- Admin liga a flag via API.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  test.affected_rows($$update public.profiles set must_change_password = true where id = '00000000-0000-4000-8000-000000000004'$$) = 1,
  'admin liga troca obrigatória de senha');
reset role;

select set_config('request.jwt.claims', '', false);
