import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, Navigate } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { Toaster } from 'sonner'
import { CloudProvider } from './api'
import { Shell } from './components/Shell'
import { Details, Overview } from './components/Resources'
import { Help, Settings } from './components/Account'
import { Auth, Register, ForgotPassword, ResetPassword, recoveryOptions } from './components/Auth'
import { HistoryPage } from './components/HistoryTable'
import { Create } from './components/Create'
import { Access } from './components/Access'

const recoveryRoute = {
  loader: recoveryOptions,
  hydrateFallbackElement: (
    <div className="center-screen" role="status">
      <span className="loader" aria-label="Загрузка" />
    </div>
  ),
}
const router = createBrowserRouter([
  { path: '/login', element: <Auth key="login" />, ...recoveryRoute },
  { path: '/register', element: <Register /> },
  { path: '/forgot-password', element: <ForgotPassword />, ...recoveryRoute },
  { path: '/reset-password', element: <ResetPassword /> },
  {
    path: '/',
    element: (
      <CloudProvider>
        <Shell />
      </CloudProvider>
    ),
    children: [
      { index: true, element: <Overview /> },
      { path: 'services/:kind', element: <Overview /> },
      { path: 'create', element: <Create /> },
      { path: 'resource/:id', element: <Details /> },
      { path: 'access', element: <Access /> },
      { path: 'activity', element: <HistoryPage /> },
      { path: 'settings', element: <Settings /> },
      { path: 'help', element: <Help /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <RouterProvider router={router} />
    <Toaster position="bottom-right" closeButton />
  </MotionConfig>,
)
