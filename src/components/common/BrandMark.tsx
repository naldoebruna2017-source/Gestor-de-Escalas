import { cn } from '@/lib/utils'

export function BrandMark({
  collapsed = false,
  className,
}: {
  collapsed?: boolean
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <img
        src="/logo-128.png"
        alt={collapsed ? 'Gestor de Escalas' : ''}
        width={32}
        height={32}
        className="size-8 shrink-0 rounded-lg object-cover ring-1 ring-border"
      />
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold tracking-tight text-foreground">
            Gestor de Escalas
          </p>
          <p className="truncate text-[11px] text-muted-foreground">CLT · Operação</p>
        </div>
      )}
    </div>
  )
}
