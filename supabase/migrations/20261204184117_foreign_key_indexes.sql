-- =============================================================================
-- Gestor de Escalas CLT — Migration 006: Índices de chaves estrangeiras
-- -----------------------------------------------------------------------------
-- Colunas de autoria referenciam profiles com ON DELETE SET NULL. Sem índice,
-- remover um usuário exige varrer estas tabelas inteiras. Apontado pelo
-- Performance Advisor do Supabase (lint 0001_unindexed_foreign_keys).
-- =============================================================================

create index absences_requested_by_idx on public.absences (requested_by);
create index absences_reviewed_by_idx on public.absences (reviewed_by);
create index business_settings_updated_by_idx on public.business_settings (updated_by);
create index published_entries_published_by_idx on public.published_schedule_entries (published_by);
create index schedule_entries_created_by_idx on public.schedule_entries (created_by);
create index schedule_entries_updated_by_idx on public.schedule_entries (updated_by);
create index schedule_periods_created_by_idx on public.schedule_periods (created_by);
create index schedule_periods_published_by_idx on public.schedule_periods (published_by);
