-- =============================================================================
-- Migration 013 — estabelecimento (unidade) no cadastro do funcionário.
--
-- Texto opcional (1 a 80 caracteres, sem espaços nas pontas). Os privilégios e
-- as políticas RLS de employees valem para a tabela inteira, então a nova
-- coluna segue as mesmas regras: a gestão grava, o funcionário só lê o próprio.
-- =============================================================================

alter table public.employees
  add column if not exists establishment text
  check (establishment = trim(establishment) and char_length(establishment) between 1 and 80);

comment on column public.employees.establishment is
  'Estabelecimento (unidade) onde o funcionário trabalha. Opcional.';
