import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type ReactElement,
  type InputHTMLAttributes,
} from 'react'
import { Link } from 'react-router-dom'
import { Dialog, DropdownMenu as Menu } from 'radix-ui'
import { Check, ChevronDown, Copy, Database, Eye, EyeOff, HardDrive, Layers3, Server, X } from 'lucide-react'
import { toast } from 'sonner'
import { APP_NAME } from '../../shared/brand'
import { catalog, regions, type Region, type Resource } from '../../shared/cloud'
import { cn } from '@/lib/utils'
import { TypeIcon } from './PixelIcon'

export { TypeIcon }
export const kindIcons = { server: Server, database: Database, storage: HardDrive, app: Layers3 }
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`
  }, [title])
}

export function Brand({ onClick }: { onClick?: () => void }) {
  const gradient = useId()
  return (
    <Link to="/" className="brand" aria-label={APP_NAME} onClick={onClick}>
      <svg width="32" height="32" viewBox="0 0 32 32" fill={`url(#${gradient})`} aria-hidden="true">
        <defs>
          <linearGradient id={gradient} x2=".35" y2="1">
            <stop stopColor="var(--foreground)" />
            <stop offset="1" stopColor="var(--plot-line)" />
          </linearGradient>
        </defs>
        <path d="M14.4 2.2a3.3 3.3 0 0 1 3.2 0L30 8.7a.87.87 0 0 1 0 1.55l-12.4 6.5a3.3 3.3 0 0 1-3.2 0L2 10.25a.87.87 0 0 1 0-1.55zM2 15.05l3.15-1.66 9.25 4.86a3.3 3.3 0 0 0 3.2 0l9.25-4.86L30 15.05a.87.87 0 0 1 0 1.55l-12.4 6.5a3.3 3.3 0 0 1-3.2 0L2 16.6a.87.87 0 0 1 0-1.55zM2 21.4l3.15-1.66 9.25 4.86a3.3 3.3 0 0 0 3.2 0l9.25-4.86L30 21.4a.87.87 0 0 1 0 1.55l-12.4 6.5a3.3 3.3 0 0 1-3.2 0L2 22.95a.87.87 0 0 1 0-1.55z" />
      </svg>
      <span>{APP_NAME}</span>
    </Link>
  )
}

// A small, mirrored variation on SmoothUI's Agent Avatar. Renaming a project
// keeps its mark; two projects with the same name can still be distinguished.
export function ProjectMark({ id }: { id: string }) {
  let seed = 0
  for (const char of id) seed = Math.imul(seed, 31) + char.charCodeAt(0)
  return (
    <svg className="project-mark" viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden="true">
      {Array.from({ length: 25 }, (_, i) => {
        const x = i % 5
        const y = Math.floor(i / 5)
        const cell = y * 3 + Math.min(x, 4 - x)
        const tone = (seed >>> (cell * 2)) & 3
        return (
          <rect key={i} x={x + 1} y={y + 1} width="1" height="1" fill="currentColor" opacity={tone / 3} />
        )
      })}
    </svg>
  )
}
export function Dropdown({
  trigger,
  children,
  align = 'end',
  label,
  inline = false,
}: {
  trigger: ReactElement
  children: ReactNode
  align?: 'start' | 'end'
  label?: string
  inline?: boolean
}) {
  const content = (
    <Menu.Content
      className="menu"
      sideOffset={7}
      align={align}
      collisionPadding={12}
      aria-label={label}
      onCloseAutoFocus={(e) => {
        if (document.querySelector('.modal[role=dialog]')) e.preventDefault()
      }}
    >
      {children}
    </Menu.Content>
  )
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>{trigger}</Menu.Trigger>
      {/* Keep menus inside the mobile drawer's focus trap. */}
      {inline ? content : <Menu.Portal>{content}</Menu.Portal>}
    </Menu.Root>
  )
}

export function Choice<T extends string>({
  value,
  options,
  onChange,
  label,
  icon,
}: {
  value: T
  options: { key: T; title: string }[]
  onChange: (value: T) => void
  label: string
  icon?: ReactNode
}) {
  return (
    <Dropdown
      trigger={
        <button
          className="btn outline compact"
          aria-label={`${label}: ${options.find((o) => o.key === value)?.title}`}
        >
          {icon}
          {options.find((o) => o.key === value)?.title}
          <ChevronDown size={14} />
        </button>
      }
    >
      {options.map((o) => (
        <Menu.Item className="menu-item" key={o.key} onSelect={() => onChange(o.key)}>
          {o.title}
          {o.key === value && <Check className="ml-auto" size={15} />}
        </Menu.Item>
      ))}
    </Dropdown>
  )
}

export function Modal({
  title,
  description,
  children,
  onClose,
  className,
  busy,
}: {
  title: string
  description?: string
  children: ReactNode
  onClose: () => void
  className?: string
  busy?: boolean
}) {
  // These dialogs can also open from shortcuts, without a Radix Dialog.Trigger.
  const opener = useRef<HTMLElement>(null)
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className={cn('modal', className)}
          {...(description ? {} : { 'aria-describedby': undefined })}
          onOpenAutoFocus={(event) => {
            if (document.activeElement instanceof HTMLElement) opener.current = document.activeElement
            const field = (event.target as HTMLElement).querySelector<HTMLInputElement>(
              'input:not([type=radio]), input:checked',
            )
            if (!field) return
            event.preventDefault()
            field.focus()
            if (field.type !== 'radio') field.select()
          }}
          onCloseAutoFocus={(event) => {
            if (!opener.current?.isConnected || document.activeElement !== document.body) return
            event.preventDefault()
            opener.current.focus({ preventScroll: true })
          }}
        >
          <div className="modal-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon-btn" disabled={busy} aria-label="Закрыть">
              <X size={19} />
            </Dialog.Close>
          </div>
          {description && (
            <Dialog.Description className="muted description">{description}</Dialog.Description>
          )}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function PasswordInput({
  label,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const [shown, setShown] = useState(false)
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="password">
        <input id={id} required minLength={8} maxLength={128} type={shown ? 'text' : 'password'} {...props} />
        <button
          type="button"
          className="icon-btn"
          aria-controls={id}
          aria-label={shown ? 'Скрыть пароль' : 'Показать пароль'}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </span>
    </div>
  )
}

export function Address({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      className="copy"
      aria-label={`Скопировать адрес ${value}`}
      title={value}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
          toast.success('Адрес скопирован')
        } catch {
          toast.error('Не удалось скопировать адрес')
        }
      }}
    >
      <span className="truncate">{value}</span>
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  )
}
export function Location({ region }: { region: Region }) {
  return <span className="location">{regions[region].city}</span>
}
export function Status({ running }: { running: boolean }) {
  return (
    <span className={cn('status', running && 'on')}>
      <i />
      {running ? 'Активен' : 'Остановлен'}
    </span>
  )
}
export function ResourceName({ name, kind, running }: Pick<Resource, 'name' | 'kind' | 'running'>) {
  return (
    <span className="name-cell">
      <TypeIcon kind={kind} running={running} />
      <span className="min-w-0">
        <strong className="truncate block" title={name}>
          {name}
        </strong>
        <small>{catalog[kind].title}</small>
      </span>
    </span>
  )
}
