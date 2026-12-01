import { Loader2 } from 'lucide-react'

export function FullScreenLoader({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background" role="status">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-hidden />
        <span>{label}</span>
      </div>
    </div>
  )
}
