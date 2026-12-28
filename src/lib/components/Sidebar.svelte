<script lang="ts">
  import { page } from '$app/state'
  import { goto } from '$app/navigation'
  import { DropdownMenu } from 'bits-ui'
  import { ChevronsUpDown, LogOut, UserRound, X } from '@lucide/svelte'
  import { cloud } from '$lib/cloud.svelte'
  import { logout, message } from '$lib/api'
  import { sections } from '$lib/navigation'
  import Brand from './Brand.svelte'
  import Menu from './Menu.svelte'
  let { close, mobile = false }: { close: () => void; mobile?: boolean } = $props()
  const app = cloud()
  let profile = $derived(app.state.profile)
  let nav: HTMLElement,
    offset = $state(0),
    hover = $state('')
  let active = $derived(
    page.params.id || page.url.pathname === '/create' ? app.back.split('?')[0] : page.url.pathname,
  )
  $effect(() => {
    const row = nav.querySelector<HTMLElement>(`[aria-current="page"]`)?.closest('li')
    if (!row || !active) return
    const align = () => (offset = row.offsetTop)
    align()
    const observer = new ResizeObserver(align)
    observer.observe(nav)
    return () => observer.disconnect()
  })
  function open(path: string) {
    close()
    goto(path, { keepFocus: !mobile })
  }
</script>

<div class="side">
  <div class="side-top">
    <Brand onclick={close} />{#if mobile}<button class="icon-btn" aria-label="Закрыть меню" onclick={close}
        ><X size={20} /></button
      >{/if}
  </div>
  <nav class="side-nav" bind:this={nav}>
    <span class="nav-indicator h-10 rounded-xl" aria-hidden="true" style:transform={`translateY(${offset}px)`}
    ></span>
    {#each sections(app) as group}
      <div class="nav-section">
        {#if group.label}<div class="nav-label">{group.label}</div>{/if}
        <ul class="flex flex-col gap-1">
          {#each group.items as item (item.path)}
            <li>
              {#if hover === item.path}<span data-slot="hover-pill"></span>{/if}
              <button
                class="nav-item h-10 rounded-xl"
                title={item.title}
                aria-current={active === item.path ? 'page' : undefined}
                onpointerenter={(e) => {
                  if (e.pointerType === 'mouse') hover = item.path
                }}
                onpointerleave={() => (hover = '')}
                onclick={() => open(item.path)}
              >
                <item.icon size={18} /><span class="truncate">{item.title}</span>
                {#if item.count}<span class="nav-count">{item.count}</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  </nav>
  <div class="side-footer">
    <Menu styleClass="profile" start inline={mobile}>
      {#snippet trigger()}
        <span class="sr-only">Меню профиля</span>
        <span class="avatar" aria-hidden="true"
          >{profile.name
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0])
            .join('')
            .toUpperCase()}</span
        >
        <span class="profile-info"><strong>{profile.name}</strong><small>{profile.email}</small></span
        ><ChevronsUpDown size={16} />
      {/snippet}
      <DropdownMenu.Item class="menu-item" onSelect={() => open('/settings')}
        ><UserRound />Профиль</DropdownMenu.Item
      >
      <DropdownMenu.Item
        class="menu-item danger-text"
        onSelect={() => {
          logout().catch((e) => (app.error = message(e)))
        }}><LogOut />Выйти</DropdownMenu.Item
      >
    </Menu>
  </div>
</div>
