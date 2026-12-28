import { getContext, setContext } from 'svelte'
import { goto } from '$app/navigation'
import type { Workspace, Command, Kind, Service, Limits, Resource } from './generated/api'
import { request, RequestError, message } from './api'

type Catalog = { catalog: Record<Kind, Service>; defaults: Limits; maximum: Limits }
export class Cloud {
  state = $state.raw<Workspace>()!
  config = $state.raw<Catalog>()!
  error = $state('')
  back = $state('/')
  private version = 0
  constructor() {
    setContext(Cloud, this)
  }
  get catalog() {
    return this.config.catalog
  }
  readonly kinds: Kind[] = ['server', 'database', 'storage', 'app']
  capacity(r: Resource) {
    return this.catalog[r.kind].plans[r.plan]
  }
  async init() {
    try {
      this.config = await request<Catalog>('catalog')
      try {
        await this.refresh(localStorage.getItem('project') || '')
      } catch (e) {
        if (e instanceof RequestError && e.status === 404) await this.refresh('')
        else throw e
      }
    } catch (e) {
      this.error = message(e)
    }
  }
  private async update(promise: Promise<Workspace>) {
    const version = ++this.version
    const next = await promise
    if (version === this.version) {
      this.state = next
      localStorage.setItem('project', next.project.id)
      this.error = ''
    }
    return next
  }
  refresh(id = this.state.project.id) {
    return this.update(request<Workspace>('workspace' + (id ? `?project=${encodeURIComponent(id)}` : '')))
  }
  perform(command: Command) {
    return this.update(request<Workspace>(`projects/${this.state.project.id}`, command))
  }
  async select(id: string) {
    try {
      await this.refresh(id)
      await goto('/')
    } catch (e) {
      this.error = message(e)
    }
  }
}
export const cloud = () => getContext<Cloud>(Cloud)
