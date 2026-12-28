import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { DropdownMenu as Menu, Popover } from 'radix-ui'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  CornerDownLeft,
  History,
  LayoutGrid,
  LogIn,
  LogOut,
  Moon,
  PanelLeft,
  Plus,
  Search,
  SearchX,
  Settings2,
  Sun,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { catalog, date, kinds, rub, type Resource } from '../../shared/cloud'
import { errorText, logout, useCloud } from '@/api'
import { useResourceList } from '@/lib/resource-list'
import { Brand, Dropdown, kindIcons, Modal, ProjectMark, TypeIcon, usePageTitle } from './UI'
import {
  AnimatedSidebar,
  AnimatedSidebarClose,
  AnimatedSidebarInset,
  AnimatedSidebarMenu,
  AnimatedSidebarMenuButton,
  AnimatedSidebarProvider,
  AnimatedSidebarTrigger,
  useAnimatedSidebar,
} from './motion/animated-sidebar'

interface Page {
  title: string
  path: string
  icon: LucideIcon
  count?: number
}
const overview = { title: 'Обзор', path: '/', icon: LayoutGrid }
const resourcePages = kinds.map((k) => ({
  title: catalog[k].plural,
  path: '/services/' + k,
  icon: kindIcons[k],
}))
const manage = [
  { title: 'Биллинг', path: '/billing', icon: Wallet },
  { title: 'История событий', path: '/activity', icon: History },
  { title: 'Настройки', path: '/settings', icon: Settings2 },
]
const help = { title: 'Центр помощи', path: '/help', icon: CircleHelp }

// A single background travels behind the labels, outside the clipped buttons.
// Measure the stationary list item in the nav's own scroll coordinates.
function NavIndicator() {
  const location = useLocation()
  const ref = useRef<HTMLSpanElement>(null)
  const [offset, setOffset] = useState<number>()
  useLayoutEffect(() => {
    const nav = ref.current!.parentElement!
    const row = nav.querySelector('[aria-current="page"]')?.closest('li')
    if (!row) {
      setOffset(undefined)
      return
    }
    const align = () => setOffset(row.offsetTop)
    align()
    const observer = new ResizeObserver(align)
    observer.observe(nav)
    return () => observer.disconnect()
  }, [location])
  return (
    <span
      ref={ref}
      className="nav-indicator h-10 rounded-xl"
      aria-hidden="true"
      hidden={offset === undefined}
      style={{ transform: `translateY(${offset ?? 0}px)` }}
    />
  )
}

function NavGroup({ title, pages }: { title?: string; pages: Page[] }) {
  const { pathname } = useLocation()
  const list = useResourceList()
  const active = pathname.startsWith('/resource/') || pathname === '/create' ? list.to.pathname : pathname
  const navigate = useNavigate()
  return (
    <section className="nav-section">
      {title && <div className="nav-label">{title}</div>}
      <AnimatedSidebarMenu
        className="gap-1"
        hoverPillClassName="rounded-xl"
        hoverPillContainerClassName="h-10"
      >
        {pages.map(({ path, title, icon: Icon, count }) => (
          <li key={path}>
            <AnimatedSidebarMenuButton
              isActive={active === path}
              showActiveIndicator={false}
              onSelect={() => navigate(path)}
              className="nav-item h-10 rounded-xl"
              icon={<Icon size={18} />}
              badge={count ? <span className="nav-count">{count}</span> : undefined}
            >
              {title}
            </AnimatedSidebarMenuButton>
          </li>
        ))}
      </AnimatedSidebarMenu>
    </section>
  )
}

function Sidebar() {
  const { profile, resources } = useCloud()
  const { setOpenMobile, isMobile } = useAnimatedSidebar()
  const navigate = useNavigate()
  const open = (path: string) => {
    setOpenMobile(false)
    navigate(path)
  }
  const initials = profile.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
  return (
    <AnimatedSidebar ariaLabel="Навигация" panelClassName="side" className="side-wrapper">
      <div className="side-top">
        <Brand onClick={() => setOpenMobile(false)} />
        {isMobile && (
          <AnimatedSidebarClose className="icon-btn">
            <X size={20} />
          </AnimatedSidebarClose>
        )}
      </div>
      <nav className="side-nav">
        <NavIndicator />
        <NavGroup pages={[overview]} />
        <NavGroup
          title="Ресурсы"
          pages={resourcePages.map((p, i) => ({
            ...p,
            count: resources.filter((r) => r.kind === kinds[i]).length,
          }))}
        />
        <NavGroup title="Управление" pages={manage} />
        <NavGroup pages={[help]} />
      </nav>
      <div className="side-footer">
        <Dropdown
          align="start"
          inline={isMobile}
          trigger={
            <button className="profile">
              <span className="sr-only">Меню профиля</span>
              <span className="avatar" aria-hidden>
                {initials}
              </span>
              <span className="profile-info">
                <strong>{profile.name}</strong>
                <small>{profile.demo ? 'Демо-аккаунт' : profile.email}</small>
              </span>
              <ChevronsUpDown size={16} />
            </button>
          }
        >
          <Menu.Item className="menu-item" onSelect={() => open('/settings')}>
            <UserRound />
            Профиль
          </Menu.Item>
          {profile.demo ? (
            <>
              <Menu.Item className="menu-item" onSelect={() => open('/login')}>
                <LogIn />
                Войти
              </Menu.Item>
              <Menu.Item className="menu-item" onSelect={() => open('/register')}>
                <Plus />
                Регистрация
              </Menu.Item>
            </>
          ) : (
            <Menu.Item className="menu-item danger-text" onSelect={logout}>
              <LogOut />
              Выйти
            </Menu.Item>
          )}
        </Dropdown>
      </div>
    </AnimatedSidebar>
  )
}

export function ProjectModal({ rename = false, onClose }: { rename?: boolean; onClose: () => void }) {
  const { project, perform } = useCloud()
  const navigate = useNavigate()
  const [name, setName] = useState(rename ? project.name : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Modal
      title={rename ? 'Переименовать проект' : 'Новый проект'}
      onClose={onClose}
      busy={busy}
      description={rename ? undefined : 'У каждого проекта свой баланс, ресурсы и история операций.'}
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            await perform({ type: rename ? 'renameProject' : 'addProject', name })
            if (!rename) navigate('/')
            toast.success(rename ? 'Имя проекта изменено' : 'Проект создан')
            onClose()
          } catch (e) {
            setError(errorText(e))
            setBusy(false)
          }
        }}
      >
        <label className="field">
          Название проекта
          <input
            required
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Новый проект"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="btn primary" disabled={!name.trim() || busy}>
          {rename ? 'Сохранить' : 'Создать проект'}
        </button>
      </form>
    </Modal>
  )
}

function Notifications() {
  const { events, perform } = useCloud()
  const [open, setOpen] = useState(false)
  const notices = events.filter((e) => e.amount >= 0)
  const unread = notices.some((e) => e.unread)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button className="icon-btn relative" aria-label="Уведомления" title="Уведомления">
          <Bell size={19} />
          {unread && <span className="bell-dot" />}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="menu notifications" align="end" sideOffset={10} collisionPadding={14}>
          <div className="flex items-center justify-between mb-3">
            <h3>Уведомления</h3>
            {unread && (
              <button
                className="icon-btn"
                title="Прочитать все"
                aria-label="Прочитать все"
                onClick={() => perform({ type: 'read' }).catch((e) => toast.error(errorText(e)))}
              >
                <CheckCheck size={18} />
              </button>
            )}
          </div>
          {notices.length === 0 && <p className="muted text-sm">Нет уведомлений</p>}
          {notices.slice(0, 5).map((e) => (
            <div key={e.id} className="notification">
              <strong>
                {e.title}
                {e.unread && <i />}
              </strong>
              <p>
                {e.amount ? `+${rub(e.amount)}` : e.description} · {date(e.createdAt, true)}
              </p>
            </div>
          ))}
          <Link className="btn subtle w-full mt-2" onClick={() => setOpen(false)} to="/activity">
            История событий <ArrowUpRight size={15} />
          </Link>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

// Adapted from 21st.dev Command Search (Spectrum UI).
function CommandSearch({ onClose }: { onClose: () => void }) {
  const { resources } = useCloud()
  const { isMobile } = useAnimatedSidebar()
  const [query, setQuery] = useState('')
  const [hovered, setHovered] = useState<string>()
  const results = useRef<HTMLDivElement>(null)
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())
  const navigate = useNavigate()
  const groups: { label: string; items: (Page & { resource?: Resource })[] }[] = [
    {
      label: 'Разделы',
      items: [
        overview,
        ...resourcePages,
        ...manage,
        help,
        { title: 'Создать ресурс', path: '/create', icon: Plus },
      ],
    },
    {
      label: 'Ресурсы',
      items: resources.map((r) => ({
        title: r.name,
        path: '/resource/' + r.id,
        icon: kindIcons[r.kind],
        resource: r,
      })),
    },
  ]
  const needle = query.trim().toLowerCase()
  const filtered = groups.map((g) => ({
    ...g,
    items: g.items.filter((i) => `${i.title} ${i.resource?.address ?? ''}`.toLowerCase().includes(needle)),
  }))
  const items = filtered.flatMap((g) => g.items)
  const current = Math.max(
    0,
    items.findIndex((i) => i.path === hovered),
  )
  const pick = (path: string) => {
    onClose()
    navigate(path)
  }
  return (
    <Modal title="Поиск" className="command" onClose={onClose}>
      <div className="query">
        <Search size={19} />
        <input
          placeholder={isMobile ? 'Ресурс или раздел' : 'Поиск по ресурсам и разделам'}
          aria-label="Поиск"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setHovered(undefined)
            results.current?.scrollTo(0, 0)
          }}
          onKeyDown={(e) => {
            if (!items.length || e.nativeEvent.isComposing) return
            if (e.key === 'Enter') pick(items[current].path)
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const next =
                items[(current + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].path
              setHovered(next)
              if (next === items[0].path) results.current?.scrollTo(0, 0)
              else rowRefs.current.get(next)?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
        <button type="button" className="search-close" aria-keyshortcuts="Escape" onClick={onClose}>
          <span className="sr-only">Закрыть поиск</span>
          {isMobile ? <X size={18} /> : <kbd>Esc</kbd>}
        </button>
      </div>
      <div ref={results} className="results">
        {!items.length && (
          <div className="empty small">
            <SearchX />
            Ничего не найдено
          </div>
        )}
        {filtered.map(
          (g) =>
            g.items.length > 0 && (
              <div key={g.label}>
                <div className="nav-label">{g.label}</div>
                {g.items.map(({ path, title, icon: Icon, resource }) => (
                  <button
                    key={path}
                    className={'menu-item w-full ' + (items[current].path === path ? 'selected' : '')}
                    ref={(node) => {
                      if (node) rowRefs.current.set(path, node)
                      else rowRefs.current.delete(path)
                    }}
                    onMouseMove={() => setHovered(path)}
                    onFocus={() => setHovered(path)}
                    onClick={() => pick(path)}
                  >
                    <span className="result-icon">
                      {resource ? (
                        <TypeIcon kind={resource.kind} running={resource.running} />
                      ) : (
                        <Icon size={17} />
                      )}
                    </span>
                    <span className="truncate" title={title}>
                      {title}
                    </span>
                    {items[current].path === path && <CornerDownLeft className="ml-auto" />}
                  </button>
                ))}
              </div>
            ),
        )}
      </div>
      <div className="search-help">
        <kbd>
          <ArrowUp />
        </kbd>
        <kbd>
          <ArrowDown />
        </kbd>
        Выбрать
        <kbd>
          <CornerDownLeft />
        </kbd>
        Открыть
      </div>
    </Modal>
  )
}

export function ThemeToggle() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark')
  const label = dark ? 'Светлая тема' : 'Тёмная тема'
  return (
    <button
      className="icon-btn"
      aria-label={label}
      title={label}
      onClick={() => {
        const theme = dark ? 'light' : 'dark'
        document.documentElement.dataset.theme = theme
        localStorage.setItem('theme', theme)
        setDark(!dark)
      }}
    >
      {dark ? <Sun size={20} /> : <Moon size={19} />}
    </button>
  )
}
function Topbar() {
  const { profile, project, projects, selectProject } = useCloud()
  const [adding, setAdding] = useState(false)
  const [search, setSearch] = useState(false)
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        if (!document.querySelector('[role=dialog]:not([inert])') || search) setSearch(!search)
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [search])
  return (
    <header className="topbar">
      <AnimatedSidebarTrigger className="icon-btn" title="Меню (Ctrl+B)">
        <PanelLeft size={18} />
      </AnimatedSidebarTrigger>
      <span className="divider" />
      <Dropdown
        align="start"
        trigger={
          <button className="project-switch" aria-label={`Проект: ${project.name}`}>
            <ProjectMark id={project.id} />
            <span className="truncate">{project.name}</span>
            <ChevronDown size={15} />
          </button>
        }
      >
        <Menu.Label className="menu-label">Проекты</Menu.Label>
        {projects.map((p) => (
          <Menu.Item className="menu-item" key={p.id} onSelect={() => selectProject(p.id)}>
            <ProjectMark id={p.id} />
            <span className="truncate">{p.name}</span>
            {p.id === project.id && <Check className="ml-auto" />}
          </Menu.Item>
        ))}
        <Menu.Separator className="menu-separator" />
        <Menu.Item className="menu-item" onSelect={() => setAdding(true)}>
          <Plus />
          Новый проект
        </Menu.Item>
      </Dropdown>
      <div className="grow" />
      <button className="search-trigger" aria-keyshortcuts="Control+k Meta+k" onClick={() => setSearch(true)}>
        <Search size={16} />
        <span className="max-[981px]:sr-only">Поиск</span>
        <kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>
      <ThemeToggle />
      <Notifications />
      {profile.demo && (
        <>
          <span className="divider" />
          <Link to="/login" className="btn outline compact login-link">
            Войти
          </Link>
        </>
      )}
      {adding && <ProjectModal onClose={() => setAdding(false)} />}
      {search && <CommandSearch onClose={() => setSearch(false)} />}
    </header>
  )
}

export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  usePageTitle(title)
  return (
    <div className="page-heading">
      <h1>{title}</h1>
      {children}
    </div>
  )
}
export function Shell() {
  const { project } = useCloud()
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname, project.id])
  return (
    <AnimatedSidebarProvider
      labels={{ toggle: 'Переключить меню', close: 'Закрыть меню' }}
      defaultOpen={localStorage.getItem('sidebar') !== 'small'}
      onOpenChange={(open) => localStorage.setItem('sidebar', open ? 'full' : 'small')}
      style={{ '--sidebar-width': 'clamp(224px, 17.8vw, 268px)', '--sidebar-width-icon': '76px' }}
    >
      <Sidebar />
      <AnimatedSidebarInset>
        <Topbar />
        <div className="workspace" key={project.id}>
          <Outlet />
        </div>
      </AnimatedSidebarInset>
    </AnimatedSidebarProvider>
  )
}
