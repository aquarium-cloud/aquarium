<script lang="ts">
  import { onMount } from 'svelte'
  import { MediaQuery } from 'svelte/reactivity'
  import { Dialog, DropdownMenu, Popover } from 'bits-ui'
  import { PanelLeft, ChevronDown, Check, Plus, Search, Bell, CheckCheck } from '@lucide/svelte'
  import ProjectMark from '$lib/components/ProjectMark.svelte'
  import { Cloud } from '$lib/cloud.svelte'
  import { message } from '$lib/api'
  import { date } from '$lib/limits'
  import Menu from '$lib/components/Menu.svelte'
  import Theme from '$lib/components/Theme.svelte'
  import Sidebar from '$lib/components/Sidebar.svelte'
  import ProjectModal from '$lib/components/ProjectModal.svelte'
  import CommandSearch from '$lib/components/Search.svelte'
  let { children } = $props()
  const app = new Cloud()
  const mobile = new MediaQuery('(max-width:767px)')
  let small = $state(localStorage.getItem('sidebar') === 'small'),
    drawer = $state(false),
    search = $state(false),
    adding = $state(false),
    notices = $state(false)
  let unread = $derived(app.state?.events.some((e) => e.unread))
  function toggle() {
    if (mobile.current) drawer = !drawer
    else {
      small = !small
      localStorage.setItem('sidebar', small ? 'small' : 'full')
    }
  }
  function shortcuts(e: KeyboardEvent) {
    if (!app.state || (!e.ctrlKey && !e.metaKey) || e.repeat) return
    if (e.code === 'KeyK' || e.code === 'KeyB') {
      e.preventDefault()
      if (search) {
        search = false
        return
      }
      if (document.querySelector('dialog[open]')) return
      if (e.code === 'KeyK') {
        drawer = false
        search = true
      } else toggle()
    }
  }
  onMount(() => {
    app.init()
    function sync() {
      if (!document.hidden && app.state) app.refresh().catch((e) => (app.error = message(e)))
    }
    const timer = setInterval(sync, 60000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  })
</script>

<svelte:window onkeydown={shortcuts} />
{#if app.state}
  <div class="flex min-h-dvh items-start">
    {#if mobile.current}
      <Dialog.Root bind:open={drawer}>
        <Dialog.Portal>
          <Dialog.Overlay class="overlay" />
          <Dialog.Content class="mobile-side">
            <Dialog.Title class="sr-only">Навигация</Dialog.Title>
            <Sidebar mobile close={() => (drawer = false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    {:else}
      <aside
        class="side-wrapper sticky top-0"
        data-slot="sidebar"
        data-state={small ? 'collapsed' : 'expanded'}
      >
        <Sidebar close={() => (drawer = false)} />
      </aside>
    {/if}
    <div class="grow min-w-0">
      <header class="topbar">
        <button
          class="icon-btn"
          aria-label="Переключить меню"
          aria-expanded={mobile.current ? drawer : !small}
          onclick={toggle}><PanelLeft size={18} /></button
        >
        <span class="divider"></span>
        <Menu styleClass="project-switch" label={`Проект: ${app.state.project.name}`} start>
          {#snippet trigger()}<ProjectMark id={app.state.project.id} /><span class="truncate"
              >{app.state.project.name}</span
            ><ChevronDown size={15} />{/snippet}
          <DropdownMenu.Group
            ><DropdownMenu.GroupHeading class="menu-label">Проекты</DropdownMenu.GroupHeading>
            {#each app.state.projects as project}
              <DropdownMenu.Item
                class="menu-item"
                onSelect={() => {
                  app.select(project.id)
                }}
                ><ProjectMark id={project.id} /><span class="truncate">{project.name}</span
                >{#if project.id === app.state.project.id}<Check class="ml-auto" />{/if}</DropdownMenu.Item
              >
            {/each}
          </DropdownMenu.Group>
          <DropdownMenu.Separator class="menu-separator" />
          <DropdownMenu.Item
            class="menu-item"
            onSelect={() => {
              adding = true
            }}><Plus />Новый проект</DropdownMenu.Item
          >
        </Menu>
        <div class="grow"></div>
        <button class="search-trigger" aria-keyshortcuts="Control+k Meta+k" onclick={() => (search = true)}
          ><Search size={16} /><span class="max-[981px]:sr-only">Поиск</span><kbd
            >{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd
          ></button
        >
        <Theme />
        <Popover.Root bind:open={notices}>
          <Popover.Trigger class="icon-btn relative" aria-label="Уведомления"
            ><Bell size={19} />{#if unread}<span class="bell-dot"></span>{/if}</Popover.Trigger
          >
          <Popover.Portal>
            <Popover.Content
              class="menu notifications"
              aria-label="Уведомления"
              align="end"
              sideOffset={10}
              collisionPadding={14}
            >
              <div class="flex items-center justify-between mb-3">
                <h3>Уведомления</h3>
                {#if unread}<button
                    class="icon-btn"
                    aria-label="Прочитать все"
                    onclick={() => app.perform({ type: 'read' }).catch((e) => (app.error = message(e)))}
                    ><CheckCheck size={18} /></button
                  >{/if}
              </div>
              {#each app.state.events.slice(0, 5) as item}
                <div class="notification">
                  <strong
                    >{item.title}{#if item.unread}<i></i>{/if}</strong
                  >
                  <p>{item.description} · {date(item.createdAt)}</p>
                </div>
              {:else}<p class="muted text-sm">Нет уведомлений</p>{/each}
              <a class="btn subtle w-full mt-2" href="/activity" onclick={() => (notices = false)}
                >История событий</a
              >
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </header>
      <main class="workspace">
        {#if app.error}<p role="alert">{app.error}</p>{/if}
        {#key app.state.project.id}{@render children()}{/key}
      </main>
    </div>
  </div>
  {#if search}<CommandSearch close={() => (search = false)} />{/if}
  {#if adding}<ProjectModal close={() => (adding = false)} />{/if}
{:else if app.error}
  <main class="center-screen">
    <p role="alert">{app.error}</p>
    <button class="btn primary" onclick={() => location.reload()}>Повторить</button>
  </main>
{:else}<main class="center-screen" role="status"><span class="loader"></span>Загружаем проект…</main>{/if}
