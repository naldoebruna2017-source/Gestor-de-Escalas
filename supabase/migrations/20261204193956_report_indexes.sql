-- =============================================================================
-- Gestor de Escalas CLT — Migration 008: Índices para relatórios (Fase 5)
-- -----------------------------------------------------------------------------
-- Relatórios consultam a escala publicada por intervalo de datas, sem filtrar
-- por funcionário; o índice existente (employee_id, work_date) não atende.
-- =============================================================================

create index published_entries_work_date_idx
  on public.published_schedule_entries (work_date);
