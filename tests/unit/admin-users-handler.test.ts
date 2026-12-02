import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createAdminUsersHandler,
  parseRequestBody,
  validateTemporaryPassword,
  type AdminUsersDeps,
} from '../../supabase/functions/admin-users/handler.ts'

const ADMIN_ID = '00000000-0000-4000-8000-000000000001'
const NEW_USER_ID = '00000000-0000-4000-8000-0000000000aa'
const EMPLOYEE_ID = '30000000-0000-4000-8000-000000000001'
const STRONG = 'SenhaForte123'

function makeDeps(overrides: Partial<AdminUsersDeps> = {}): AdminUsersDeps {
  return {
    getCallerId: vi.fn().mockResolvedValue(ADMIN_ID),
    isActiveAdmin: vi.fn().mockResolvedValue(true),
    getEmployeeLink: vi.fn().mockResolvedValue({ exists: true, archived: false, profileId: null }),
    inviteUser: vi.fn().mockResolvedValue({ ok: true, userId: NEW_USER_ID }),
    createUserWithPassword: vi.fn().mockResolvedValue({ ok: true, userId: NEW_USER_ID }),
    updateProfile: vi.fn().mockResolvedValue(undefined),
    linkEmployee: vi.fn().mockResolvedValue(undefined),
    deleteUser: vi.fn().mockResolvedValue(undefined),
    userExists: vi.fn().mockResolvedValue(true),
    setPassword: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

function post(body: unknown, token: string | null = 'jwt') {
  return new Request('https://fn.local/admin-users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://app.local',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

const inviteBody = {
  action: 'create',
  mode: 'invite',
  email: '  Nova@Bar.com ',
  fullName: 'Nova Pessoa',
  role: 'manager',
}

describe('validateTemporaryPassword', () => {
  it('exige tamanho e complexidade', () => {
    expect(validateTemporaryPassword(STRONG)).toBeNull()
    expect(validateTemporaryPassword('Curta1')).toMatch(/10 caracteres/)
    expect(validateTemporaryPassword('semmaiuscula123')).toMatch(/maiúsculas/)
    expect(validateTemporaryPassword('SEMMINUSCULA123')).toMatch(/maiúsculas/)
    expect(validateTemporaryPassword('SemNumerosAqui')).toMatch(/números/)
    expect(validateTemporaryPassword(undefined)).toMatch(/Informe/)
  })
})

describe('parseRequestBody', () => {
  it('normaliza email e nome', () => {
    const result = parseRequestBody(inviteBody)
    expect(result).toMatchObject({
      ok: true,
      value: { email: 'nova@bar.com', fullName: 'Nova Pessoa' },
    })
  })

  it('rejeita papel, modo, email e funcionário inválidos', () => {
    expect(parseRequestBody({ ...inviteBody, role: 'root' })).toEqual({
      ok: false,
      message: 'Papel inválido.',
    })
    expect(parseRequestBody({ ...inviteBody, mode: 'magic' }).ok).toBe(false)
    expect(parseRequestBody({ ...inviteBody, email: 'x' }).ok).toBe(false)
    expect(parseRequestBody({ ...inviteBody, employeeId: 'abc' }).ok).toBe(false)
    expect(parseRequestBody({ action: 'drop' }).ok).toBe(false)
    expect(parseRequestBody(null).ok).toBe(false)
  })

  it('exige senha forte no modo senha', () => {
    expect(parseRequestBody({ ...inviteBody, mode: 'password', temporaryPassword: '123' }).ok).toBe(
      false,
    )
    expect(
      parseRequestBody({ ...inviteBody, mode: 'password', temporaryPassword: STRONG }).ok,
    ).toBe(true)
  })
})

describe('createAdminUsersHandler', () => {
  let deps: AdminUsersDeps

  beforeEach(() => {
    deps = makeDeps()
  })

  it('responde ao preflight CORS', async () => {
    const response = await createAdminUsersHandler(deps)(
      new Request('https://fn.local', { method: 'OPTIONS' }),
    )
    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST')
  })

  it('restringe CORS às origens configuradas', async () => {
    const handler = createAdminUsersHandler(deps, { allowedOrigins: ['https://app.local'] })
    const response = await handler(post(inviteBody))
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://app.local')
  })

  it('recusa métodos diferentes de POST', async () => {
    const response = await createAdminUsersHandler(deps)(
      new Request('https://fn.local', { method: 'GET' }),
    )
    expect(response.status).toBe(405)
  })

  it('exige token', async () => {
    const response = await createAdminUsersHandler(deps)(post(inviteBody, null))
    expect(response.status).toBe(401)
    expect(deps.getCallerId).not.toHaveBeenCalled()
  })

  it('recusa token inválido', async () => {
    deps = makeDeps({ getCallerId: vi.fn().mockResolvedValue(null) })
    const response = await createAdminUsersHandler(deps)(post(inviteBody))
    expect(response.status).toBe(401)
  })

  it('recusa quem não é administrador ativo, sem tocar no Auth', async () => {
    deps = makeDeps({ isActiveAdmin: vi.fn().mockResolvedValue(false) })
    const response = await createAdminUsersHandler(deps)(post(inviteBody))
    expect(response.status).toBe(403)
    expect(deps.inviteUser).not.toHaveBeenCalled()
  })

  it('recusa JSON inválido', async () => {
    const response = await createAdminUsersHandler(deps)(post('{not json'))
    expect(response.status).toBe(400)
  })

  it('convida usuário, aplica papel e não exige troca de senha', async () => {
    const response = await createAdminUsersHandler(deps)(post(inviteBody))
    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ userId: NEW_USER_ID, mode: 'invite' })
    expect(deps.inviteUser).toHaveBeenCalledWith('nova@bar.com', 'Nova Pessoa')
    expect(deps.updateProfile).toHaveBeenCalledWith(NEW_USER_ID, {
      role: 'manager',
      fullName: 'Nova Pessoa',
      mustChangePassword: false,
    })
    expect(deps.linkEmployee).not.toHaveBeenCalled()
  })

  it('cria com senha temporária, exige troca e vincula funcionário', async () => {
    const response = await createAdminUsersHandler(deps)(
      post({ ...inviteBody, mode: 'password', temporaryPassword: STRONG, employeeId: EMPLOYEE_ID }),
    )
    expect(response.status).toBe(201)
    expect(deps.createUserWithPassword).toHaveBeenCalledWith('nova@bar.com', 'Nova Pessoa', STRONG)
    expect(deps.updateProfile).toHaveBeenCalledWith(
      NEW_USER_ID,
      expect.objectContaining({ mustChangePassword: true }),
    )
    expect(deps.linkEmployee).toHaveBeenCalledWith(EMPLOYEE_ID, NEW_USER_ID)
  })

  it('não cria conta para funcionário já vinculado ou arquivado', async () => {
    deps = makeDeps({
      getEmployeeLink: vi
        .fn()
        .mockResolvedValue({ exists: true, archived: false, profileId: 'outro' }),
    })
    expect(
      (await createAdminUsersHandler(deps)(post({ ...inviteBody, employeeId: EMPLOYEE_ID })))
        .status,
    ).toBe(409)

    deps = makeDeps({
      getEmployeeLink: vi.fn().mockResolvedValue({ exists: true, archived: true, profileId: null }),
    })
    expect(
      (await createAdminUsersHandler(deps)(post({ ...inviteBody, employeeId: EMPLOYEE_ID })))
        .status,
    ).toBe(400)
    expect(deps.inviteUser).not.toHaveBeenCalled()
  })

  it('informa email já cadastrado', async () => {
    deps = makeDeps({
      inviteUser: vi
        .fn()
        .mockResolvedValue({ ok: false, reason: 'already_exists', message: 'exists' }),
    })
    const response = await createAdminUsersHandler(deps)(post(inviteBody))
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({ code: 'email_exists' })
  })

  it('desfaz a conta se a configuração do perfil falhar', async () => {
    deps = makeDeps({ updateProfile: vi.fn().mockRejectedValue(new Error('db down')) })
    const response = await createAdminUsersHandler(deps)(post(inviteBody))
    expect(response.status).toBe(500)
    expect(deps.deleteUser).toHaveBeenCalledWith(NEW_USER_ID)
  })

  it('redefine senha temporária de outro usuário e exige troca', async () => {
    const response = await createAdminUsersHandler(deps)(
      post({ action: 'set-temporary-password', userId: NEW_USER_ID, temporaryPassword: STRONG }),
    )
    expect(response.status).toBe(200)
    expect(deps.setPassword).toHaveBeenCalledWith(NEW_USER_ID, STRONG)
    expect(deps.updateProfile).toHaveBeenCalledWith(NEW_USER_ID, { mustChangePassword: true })
  })

  it('não redefine a própria senha nem de usuário inexistente', async () => {
    const self = await createAdminUsersHandler(deps)(
      post({ action: 'set-temporary-password', userId: ADMIN_ID, temporaryPassword: STRONG }),
    )
    expect(self.status).toBe(400)

    deps = makeDeps({ userExists: vi.fn().mockResolvedValue(false) })
    const missing = await createAdminUsersHandler(deps)(
      post({ action: 'set-temporary-password', userId: NEW_USER_ID, temporaryPassword: STRONG }),
    )
    expect(missing.status).toBe(404)
    expect(deps.setPassword).not.toHaveBeenCalled()
  })

  it('responde 500 sem vazar detalhes em erro inesperado', async () => {
    deps = makeDeps({ setPassword: vi.fn().mockRejectedValue(new Error('segredo interno')) })
    const response = await createAdminUsersHandler(deps)(
      post({ action: 'set-temporary-password', userId: NEW_USER_ID, temporaryPassword: STRONG }),
    )
    expect(response.status).toBe(500)
    expect(JSON.stringify(await response.json())).not.toContain('segredo interno')
  })
})
