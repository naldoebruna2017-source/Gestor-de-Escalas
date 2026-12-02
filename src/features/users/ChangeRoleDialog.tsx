import { useState } from 'react'
import { Loader2 } from 'lucide-react'

import { FormRootError } from '@/components/common/FormRootError'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useUpdateUserRole } from '@/features/users/queries'
import { toUserMessage } from '@/lib/errors'
import { APP_ROLES } from '@/schemas/user.schema'
import type { UserWithEmployee } from '@/services/users.service'
import type { AppRole } from '@/types/domain'
import { ROLE_LABELS } from '@/utils/schedule'

const ROLE_DESCRIPTIONS: Record<AppRole, string> = {
  admin: 'Controle total, incluindo usuários e configurações.',
  manager: 'Opera escalas, funcionários, turnos e ausências.',
  employee: 'Vê apenas a própria escala publicada e seus dados.',
}

export function ChangeRoleDialog({
  user,
  onOpenChange,
}: {
  user: UserWithEmployee | null
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={user !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* O conteúdo monta a cada abertura, reiniciando o estado do formulário. */}
        {user && (
          <ChangeRoleContent key={user.id} user={user} onClose={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ChangeRoleContent({ user, onClose }: { user: UserWithEmployee; onClose: () => void }) {
  const mutation = useUpdateUserRole()
  const [role, setRole] = useState<AppRole>(user.role)
  const [error, setError] = useState<string>()

  async function handleSave() {
    try {
      await mutation.mutateAsync({ userId: user.id, role })
      onClose()
    } catch (cause) {
      setError(toUserMessage(cause))
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Alterar papel</DialogTitle>
        <DialogDescription>{user.full_name || user.email}</DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="role-select">Papel</Label>
        <Select value={role} onValueChange={(value) => setRole(value as AppRole)}>
          <SelectTrigger id="role-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {APP_ROLES.map((item) => (
              <SelectItem key={item} value={item}>
                {ROLE_LABELS[item]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</p>
      </div>
      <FormRootError message={error} />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button onClick={handleSave} disabled={mutation.isPending || role === user.role}>
          {mutation.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Salvar
        </Button>
      </DialogFooter>
    </>
  )
}
