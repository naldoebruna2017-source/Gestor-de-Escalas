import { RouterProvider } from 'react-router-dom'

import { AppProviders } from '@/app/providers'
import { router } from '@/app/router'
import { ConfigurationRequired } from '@/components/common/ConfigurationRequired'
import { envResult } from '@/lib/env'

export function App() {
  if (!envResult.ok) {
    return <ConfigurationRequired issues={envResult.issues} />
  }

  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  )
}
