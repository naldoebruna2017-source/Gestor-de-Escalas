import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { toast } from 'sonner'

import { toUserMessage } from '@/lib/errors'

type AppMutationOptions<TVariables, TData> = {
  mutationFn: (variables: TVariables) => Promise<TData>
  /** Mensagem de sucesso (toast). */
  successMessage?: string | ((variables: TVariables, data: TData) => string)
  /** Chaves invalidadas após sucesso. */
  invalidate: QueryKey[]
  /**
   * Exibe toast de erro. Desative em formulários, que mostram o erro no
   * próprio diálogo (o erro continua sendo propagado por mutateAsync).
   */
  errorToast?: boolean
}

export function useAppMutation<TVariables, TData = void>({
  mutationFn,
  successMessage,
  invalidate,
  errorToast = true,
}: AppMutationOptions<TVariables, TData>) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onSuccess: async (data, variables) => {
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      if (successMessage) {
        toast.success(
          typeof successMessage === 'function' ? successMessage(variables, data) : successMessage,
        )
      }
    },
    onError: (error) => {
      if (errorToast) toast.error(toUserMessage(error))
    },
  })
}
