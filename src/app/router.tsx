import { lazy, Suspense, type ComponentType } from 'react'
import { createBrowserRouter } from 'react-router-dom'

import { HomeRedirect, StaffRoutes } from '@/app/route-guards'
import { FullScreenLoader } from '@/components/common/FullScreenLoader'
import { PageSkeleton } from '@/components/common/PageSkeleton'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { AppLayout } from '@/layouts/AppLayout'
import RouteErrorPage from '@/pages/RouteErrorPage'

/** Carregamento sob demanda (code splitting por página). */
function page(loader: () => Promise<{ default: ComponentType }>, fullScreen = false) {
  const Component = lazy(loader)
  return (
    <Suspense fallback={fullScreen ? <FullScreenLoader /> : <PageSkeleton />}>
      <Component />
    </Suspense>
  )
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/login', element: page(() => import('@/features/auth/LoginPage'), true) },
      {
        path: '/definir-senha',
        element: page(() => import('@/features/auth/SetPasswordPage'), true),
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            children: [
              {
                index: true,
                element: (
                  <HomeRedirect
                    staffElement={page(() => import('@/features/dashboard/DashboardPage'))}
                  />
                ),
              },
              {
                path: 'minha-escala',
                element: page(() => import('@/features/my-schedule/MySchedulePage')),
              },
              {
                element: <StaffRoutes />,
                children: [
                  {
                    path: 'escalas',
                    element: page(() => import('@/features/schedules/SchedulesPage')),
                  },
                  {
                    path: 'funcionarios',
                    element: page(() => import('@/features/employees/EmployeesPage')),
                  },
                  { path: 'turnos', element: page(() => import('@/features/shifts/ShiftsPage')) },
                  {
                    path: 'ausencias',
                    element: page(() => import('@/features/absences/AbsencesPage')),
                  },
                  {
                    path: 'relatorios',
                    element: page(() => import('@/features/reports/ReportsPage')),
                  },
                  {
                    path: 'configuracoes',
                    element: page(() => import('@/features/settings/SettingsPage')),
                  },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: page(() => import('@/pages/NotFoundPage'), true) },
    ],
  },
])
