import { useLocation } from 'react-router-dom'
import { catalog, kinds } from '../../shared/cloud'

// Keep the originating list and its filters when opening or creating a resource.
export function useResourceList() {
  const { pathname, search, state } = useLocation()
  const inList = pathname === '/' || pathname.startsWith('/services/')
  const origin = inList ? { pathname, search } : state?.list
  const kind = kinds.find((key) => origin?.pathname === `/services/${key}`)
  const to = { pathname: kind ? `/services/${kind}` : '/', search: origin?.search ?? '' }
  return { to, title: kind ? catalog[kind].plural : 'Обзор', state: { list: to } }
}
