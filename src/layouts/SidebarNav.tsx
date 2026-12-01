import { NavLink } from 'react-router-dom'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useVisibleNavItems } from '@/layouts/use-visible-nav-items'
import { cn } from '@/lib/utils'

type SidebarNavProps = {
  collapsed?: boolean
  onNavigate?: () => void
}

export function SidebarNav({ collapsed = false, onNavigate }: SidebarNavProps) {
  const items = useVisibleNavItems()

  return (
    <nav aria-label="Navegação principal" className="flex flex-col gap-1">
      {items.map((item) => {
        const link = (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group relative flex h-9 items-center gap-3 rounded-md px-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors',
                'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                'focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none',
                isActive && 'bg-sidebar-accent text-sidebar-accent-foreground',
                collapsed && 'justify-center px-0',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-sidebar-primary opacity-0 transition-opacity',
                    isActive && 'opacity-100',
                  )}
                />
                <item.icon
                  aria-hidden
                  className={cn(
                    'size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-sidebar-accent-foreground',
                    isActive && 'text-sidebar-primary',
                  )}
                />
                {collapsed ? (
                  <span className="sr-only">{item.label}</span>
                ) : (
                  <span className="truncate">{item.label}</span>
                )}
              </>
            )}
          </NavLink>
        )

        if (!collapsed) return link

        return (
          <Tooltip key={item.path}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              {item.label}
            </TooltipContent>
          </Tooltip>
        )
      })}
    </nav>
  )
}
