-- =============================================================================
-- Migration 010 — tipo de lançamento "Day Off".
--
-- Dia de folga concedido além da folga semanal (DSR): não é trabalho, não soma
-- horas e conta como dia de descanso. Fica em migration própria porque um valor
-- novo de enum só pode ser usado depois que a transação que o criou termina.
-- =============================================================================

alter type public.schedule_entry_type add value if not exists 'bonus_day_off' after 'day_off';

comment on type public.schedule_entry_type is
  'work: trabalho; day_off: folga; bonus_day_off: Day Off (folga concedida além da semanal); vacation: férias; medical_leave: atestado; absence: falta; time_bank: banco de horas.';
