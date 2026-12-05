-- =============================================================================
-- Testes da Migration 012 — inscrições de push e marcação de envio.
--   func1 (login)  perfil 00000000-0000-4000-8000-000000000003
--   func2 (login)  perfil 00000000-0000-4000-8000-000000000004
--   gerente ativo  perfil 00000000-0000-4000-8000-000000000005
-- =============================================================================

-- Anônimo não registra aparelho.
set role anon;
select test.expect_error(
  $$select public.register_push_subscription('https://push.example.com/a', repeat('k', 87), repeat('a', 22))$$,
  '42501', 'anônimo não registra aparelho');
reset role;

-- Funcionário 1 registra o aparelho.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', false);
set role authenticated;
select public.register_push_subscription('https://push.example.com/aparelho-1', repeat('k', 87), repeat('a', 22), 'Teste');
select test.assert(
  (select count(*) = 1 from public.push_subscriptions where endpoint = 'https://push.example.com/aparelho-1'),
  'funcionário registra e lê a própria inscrição');
select test.expect_error(
  $$select public.register_push_subscription('http://inseguro.example.com/x', repeat('k', 87), repeat('a', 22))$$,
  '22023', 'endpoint sem https rejeitado');
select test.expect_error(
  $$select public.register_push_subscription('https://push.example.com/x', 'curta', repeat('a', 22))$$,
  '22023', 'chave inválida rejeitada');
select test.expect_error(
  $$insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth)
    values ('00000000-0000-4000-8000-000000000004', 'https://push.example.com/forjado', repeat('k', 87), repeat('a', 22))$$,
  '42501', 'inserção direta na tabela bloqueada (inclusive em nome de outro)');
select test.expect_error(
  $$update public.notifications set push_sent_at = now()$$,
  '42501', 'funcionário não altera push_sent_at');
reset role;

-- Funcionário 2 não vê a inscrição do 1 e não consegue removê-la.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}', false);
set role authenticated;
select test.assert(
  (select count(*) = 0 from public.push_subscriptions),
  'funcionário não vê inscrições de outros');
select public.unregister_push_subscription('https://push.example.com/aparelho-1');
reset role;
select test.assert(
  (select count(*) = 1 from public.push_subscriptions where endpoint = 'https://push.example.com/aparelho-1'),
  'funcionário não remove inscrição de outro');

-- Mesmo aparelho usado pelo funcionário 2: a inscrição passa a ser dele.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}', false);
set role authenticated;
select public.register_push_subscription('https://push.example.com/aparelho-1', repeat('n', 87), repeat('b', 22));
select test.assert(
  (select count(*) = 1 and bool_and(p256dh = repeat('n', 87)) from public.push_subscriptions),
  'aparelho reutilizado passa para o último usuário que o registrou');
select public.unregister_push_subscription('https://push.example.com/aparelho-1');
select test.assert(
  (select count(*) = 0 from public.push_subscriptions),
  'usuário remove a própria inscrição (ex.: ao sair)');
reset role;

select test.assert(
  (select count(*) = 0 from public.push_subscriptions where endpoint = 'https://push.example.com/aparelho-1'),
  'inscrição removida de fato');

-- service_role (Edge Function) marca o envio.
set role service_role;
update public.notifications set push_sent_at = now() where push_sent_at is null;
reset role;
select test.assert(
  (select count(*) > 0 and bool_and(push_sent_at is not null) from public.notifications),
  'service_role marca notificações como enviadas por push');

select set_config('request.jwt.claims', '', false);
