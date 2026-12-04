import { useState } from 'react'
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Outlet, useLocation } from 'react-router-dom'

import { BrandMark } from '@/components/common/BrandMark'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { NotificationBell } from '@/features/notifications/NotificationBell'
import { usePersistentState } from '@/hooks/use-persistent-state'
import { NAV_ITEMS } from '@/layouts/navigation'
import { SidebarNav } from '@/layouts/SidebarNav'
import { UserMenu } from '@/layouts/UserMenu'
import { cn } from '@/lib/utils'
import { capitalize, formatDate, formatWeekday, todayInAppZone } from '@/utils/datetime'

function useCurrentSectionLabel(): string {
  const { pathname } = useLocation()
  const match = NAV_ITEMS.filter((item) =>
    item.path === '/' ? pathname === '/' : pathname.startsWith(item.path),
  ).sort((a, b) => b.path.length - a.path.length)[0]
  return match?.label ?? ''
}

export function AppLayout() {
  const [collapsed, setCollapsed] = usePersistentState('layout:sidebar-collapsed', false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const sectionLabel = useCurrentSectionLabel()
  const today = todayInAppZone()

  return (
    <div className="flex min-h-dvh">
      {/* Sidebar — desktop */}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:flex print:hidden',
          collapsed ? 'w-[68px]' : 'w-64',
        )}
      >
        <div className={cn('flex h-14 items-center px-4', collapsed && 'justify-center px-0')}>
          <BrandMark collapsed={collapsed} />
        </div>
        <Separator className="bg-sidebar-border" />
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <SidebarNav collapsed={collapsed} />
        </div>
        <Separator className="bg-sidebar-border" />
        <div className="space-y-1 p-3">
          <UserMenu collapsed={collapsed} />
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              'w-full text-muted-foreground',
              collapsed ? 'justify-center px-0' : 'justify-start',
            )}
            onClick={() => setCollapsed((value) => !value)}
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
          >
            {collapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
            {!collapsed && 'Recolher menu'}
          </Button>
        </div>
      </aside>

      {/* Sidebar — mobile */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 gap-0 bg-sidebar p-0">
          <SheetHeader className="h-14 justify-center px-4 py-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Navegação principal do sistema</SheetDescription>
            <BrandMark />
          </SheetHeader>
          <Separator className="bg-sidebar-border" />
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <SidebarNav onNavigate={() => setMobileOpen(false)} />
          </div>
          <Separator className="bg-sidebar-border" />
          <div className="p-3">
            <UserMenu />
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-6 print:hidden">
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menu"
          >
            <Menu aria-hidden />
          </Button>
          <p className="truncate text-sm font-medium text-foreground">{sectionLabel}</p>
          <div className="ml-auto flex items-center gap-3">
            <div className="text-right text-xs leading-tight text-muted-foreground tabular-nums">
              <span className="hidden sm:inline">{capitalize(formatWeekday(today))}, </span>
              {formatDate(today)}
            </div>
            <NotificationBell />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
