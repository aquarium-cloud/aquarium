import {
  LayoutGrid,
  Server,
  Database,
  HardDrive,
  Boxes,
  Users,
  History,
  Settings2,
  CircleHelp,
} from '@lucide/svelte'
import type { Cloud } from './cloud.svelte'
export type Section = { title: string; path: string; icon: typeof Server; count?: number }
export const resourceIcons = { server: Server, database: Database, storage: HardDrive, app: Boxes }
export function sections(app: Cloud): { label: string; items: Section[] }[] {
  return [
    { label: '', items: [{ title: 'Обзор', path: '/', icon: LayoutGrid }] },
    {
      label: 'Ресурсы',
      items: app.kinds.map((kind) => ({
        title: app.catalog[kind].plural,
        path: '/services/' + kind,
        icon: resourceIcons[kind],
        count: app.state.resources.filter((r) => r.kind === kind).length,
      })),
    },
    {
      label: 'Управление',
      items: [
        ...(app.state.profile.owner ? [{ title: 'Пользователи', path: '/access', icon: Users }] : []),
        { title: 'История событий', path: '/activity', icon: History },
        { title: 'Настройки', path: '/settings', icon: Settings2 },
      ],
    },
    { label: '', items: [{ title: 'Центр помощи', path: '/help', icon: CircleHelp }] },
  ]
}
