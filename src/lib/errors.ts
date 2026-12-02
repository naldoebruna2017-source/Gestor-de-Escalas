/**
 * Converte erros do Supabase/PostgreSQL em mensagens para o usuário.
 *
 * - Mensagens lançadas pelos triggers do sistema já estão em português e são
 *   repassadas como estão.
 * - Mensagens nativas do PostgreSQL (em inglês) são traduzidas pelo código
 *   SQLSTATE e, quando possível, pelo nome da constraint violada.
 */

type ErrorLike = { code?: unknown; message?: unknown; details?: unknown }

const CONSTRAINT_MESSAGES: Record<string, string> = {
  departments_name_active_key: 'Já existe um setor com este nome.',
  positions_name_active_key: 'Já existe um cargo com este nome.',
  shift_templates_name_active_key: 'Já existe um turno com este nome.',
  employees_registration_code_active_key: 'Já existe um funcionário com esta matrícula.',
  employees_profile_id_active_key: 'Este usuário já está vinculado a outro funcionário.',
  employees_termination_after_hire: 'A data de desligamento deve ser posterior à admissão.',
  employees_terminated_requires_date: 'Informe a data de desligamento.',
  employees_contract_weekly_minutes_check: 'A carga semanal deve estar entre 1h e 44h.',
  shift_templates_distinct_times: 'O início e o término do turno devem ser diferentes.',
  shift_templates_break_lt_duration: 'O intervalo deve ser menor que a duração do turno.',
  schedule_periods_no_overlap: 'Já existe uma escala que cobre parte deste período.',
  schedule_entries_no_overlap: 'O funcionário já possui um turno neste horário.',
  schedule_entries_one_non_work_per_day: 'O funcionário já possui uma ausência neste dia.',
  absences_no_overlap: 'Já existe uma ausência ativa neste período para o funcionário.',
}

const SQLSTATE_MESSAGES: Record<string, string> = {
  '23505': 'Registro duplicado.',
  '23503': 'Este registro está relacionado a outros cadastros.',
  '23514': 'Dados inválidos.',
  '23502': 'Preencha os campos obrigatórios.',
  '23P01': 'Conflito com um registro existente.',
  '22023': 'Valor inválido.',
  '42501': 'Você não tem permissão para esta operação.',
  PGRST116: 'Registro não encontrado.',
  PGRST301: 'Sua sessão expirou. Entre novamente.',
}

function isNativePostgresMessage(message: string): boolean {
  return /violates|permission denied|duplicate key|row-level security|null value in column|invalid input/i.test(
    message,
  )
}

function extractConstraint(error: ErrorLike): string | null {
  const text = `${String(error.message ?? '')} ${String(error.details ?? '')}`
  const match = /constraint "([^"]+)"/.exec(text)
  return match?.[1] ?? null
}

export function toUserMessage(
  error: unknown,
  fallback = 'Não foi possível concluir a operação. Tente novamente.',
): string {
  if (!error) return fallback

  if (error instanceof TypeError && /fetch|network/i.test(error.message)) {
    return 'Sem conexão com o servidor. Verifique a internet e tente novamente.'
  }

  if (typeof error === 'object') {
    const candidate = error as ErrorLike
    const code = typeof candidate.code === 'string' ? candidate.code : undefined
    const message = typeof candidate.message === 'string' ? candidate.message : ''

    if (code) {
      const constraint = extractConstraint(candidate)
      if (constraint && CONSTRAINT_MESSAGES[constraint]) return CONSTRAINT_MESSAGES[constraint]
      // Mensagens dos triggers do sistema (em português).
      if (message && !isNativePostgresMessage(message) && /^(23|42|22)/.test(code)) return message
      if (SQLSTATE_MESSAGES[code]) return SQLSTATE_MESSAGES[code]
    }

    // Erros da aplicação (ex.: AppError) já carregam mensagem amigável.
    if (error instanceof AppError) return error.message
  }

  return fallback
}

/** Erro com mensagem já adequada ao usuário. */
export class AppError extends Error {
  readonly code?: string

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
  }
}
