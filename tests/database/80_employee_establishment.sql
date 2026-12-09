-- =============================================================================
-- Testes da Migration 013 — estabelecimento do funcionário.
--   func1 (login)  perfil 00000000-0000-4000-8000-000000000003
--   gerente ativo  perfil 00000000-0000-4000-8000-000000000005
-- =============================================================================

-- Gerente grava o estabelecimento.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}', false);
set role authenticated;
update public.employees set establishment = 'Tokyo Centro'
 where profile_id = '00000000-0000-4000-8000-000000000003';
select test.assert(
  (select establishment = 'Tokyo Centro' from public.employees
    where profile_id = '00000000-0000-4000-8000-000000000003'),
  'gestão grava o estabelecimento');
select test.expect_error(
  $$update public.employees set establishment = '' where profile_id = '00000000-0000-4000-8000-000000000003'$$,
  '23514', 'estabelecimento vazio rejeitado');
select test.expect_error(
  $$update public.employees set establishment = ' Tokyo ' where profile_id = '00000000-0000-4000-8000-000000000003'$$,
  '23514', 'estabelecimento com espaços nas pontas rejeitado');
select test.expect_error(
  $$update public.employees set establishment = repeat('x', 81) where profile_id = '00000000-0000-4000-8000-000000000003'$$,
  '23514', 'estabelecimento acima de 80 caracteres rejeitado');
reset role;

-- O funcionário lê o próprio estabelecimento, mas não altera.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select establishment = 'Tokyo Centro' from public.employees),
  'funcionário lê o próprio estabelecimento');
update public.employees set establishment = 'Outro';
reset role;
select test.assert(
  (select establishment = 'Tokyo Centro' from public.employees
    where profile_id = '00000000-0000-4000-8000-000000000003'),
  'funcionário não altera o estabelecimento');

select set_config('request.jwt.claims', '', false);
