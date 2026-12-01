-- =============================================================================
-- Gestor de Escalas CLT — seed.sql
-- -----------------------------------------------------------------------------
-- Executado apenas no ambiente LOCAL (`supabase db reset`).
--
-- Intencionalmente NÃO contém funcionários, turnos ou escalas fictícias:
-- todos os dados operacionais devem ser cadastrados pelo sistema.
-- A linha única de business_settings é criada pela migration de fundação.
--
-- Para criar o primeiro administrador (local ou produção):
--   1. Crie o usuário em Authentication → Users (cadastro público desativado).
--   2. No SQL Editor, promova-o:
--        update public.profiles set role = 'admin' where email = '<email-do-gerente>';
-- =============================================================================

select 1;
