import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'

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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useSaveDepartment } from '@/features/organization/queries'
import { toUserMessage } from '@/lib/errors'
import {
  departmentSchema,
  type DepartmentFormInput,
  type DepartmentFormOutput,
} from '@/schemas/department.schema'
import type { Department } from '@/services/departments.service'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  department?: Department | null
}

export function DepartmentFormDialog({ open, onOpenChange, department }: Props) {
  const save = useSaveDepartment()
  const form = useForm<DepartmentFormInput, unknown, DepartmentFormOutput>({
    resolver: zodResolver(departmentSchema),
    defaultValues: { name: '', description: '' },
  })

  useEffect(() => {
    if (open) {
      form.reset({ name: department?.name ?? '', description: department?.description ?? '' })
    }
  }, [open, department, form])

  async function onSubmit(values: DepartmentFormOutput) {
    try {
      await save.mutateAsync({ id: department?.id, values })
      onOpenChange(false)
    } catch (error) {
      form.setError('root', { message: toUserMessage(error) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{department ? 'Editar setor' : 'Novo setor'}</DialogTitle>
          <DialogDescription>Setores agrupam cargos, funcionários e turnos.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome</FormLabel>
                  <FormControl>
                    <Input placeholder="Ex.: Salão" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descrição (opcional)</FormLabel>
                  <FormControl>
                    <Textarea rows={2} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormRootError message={form.formState.errors.root?.message} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
