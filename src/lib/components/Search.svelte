<script lang="ts">
  import { goto } from '$app/navigation'
  import { Search, Plus, CornerDownLeft, ArrowUp, ArrowDown, X } from '@lucide/svelte'
  import { cloud } from '$lib/cloud.svelte'
  import { sections } from '$lib/navigation'
  import type { Resource } from '$lib/generated/api'
  import Modal from './Modal.svelte'
  import Pixel from './Pixel.svelte'
  let { close }: { close: () => void } = $props()
  const app = cloud()
  let query = $state(''),
    current = $state(0),
    results: HTMLDivElement
  type Entry = { title: string; path: string; icon?: typeof Plus; resource?: Resource }
  let pages = $derived([
    ...sections(app).flatMap((g) => g.items),
    { title: 'Создать ресурс', path: '/create', icon: Plus },
  ])
  let groups = $derived(
    [
      { label: 'Разделы', items: pages as Entry[] },
      {
        label: 'Ресурсы',
        items: app.state.resources.map((r) => ({
          title: r.name,
          path: '/resource/' + r.id,
          resource: r,
        })) as Entry[],
      },
    ].map((g) => ({
      ...g,
      items: g.items.filter((i) =>
        `${i.title} ${i.resource?.address ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    })),
  )
  let items = $derived(groups.flatMap((g) => g.items))
  function pick(path: string) {
    close()
    goto(path)
  }
  function key(e: KeyboardEvent) {
    if (e.isComposing || !items.length) return
    if (e.key === 'Enter' && items[current]) pick(items[current].path)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      current = (current + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      if (!current) results.scrollTop = 0
      else results.querySelectorAll('button')[current].scrollIntoView({ block: 'nearest' })
    }
  }
</script>

<Modal title="Поиск" {close} variant="command">
  <div class="query">
    <Search size={19} /><input
      aria-label="Поиск"
      placeholder="Поиск по ресурсам и разделам"
      bind:value={query}
      oninput={() => {
        current = 0
        results.scrollTop = 0
      }}
      onkeydown={key}
    />
    <button class="search-close" aria-keyshortcuts="Escape" onclick={close}
      ><span class="sr-only">Закрыть поиск</span><span class="md:hidden"><X size={18} /></span><kbd
        class="max-md:hidden">Esc</kbd
      ></button
    >
  </div>
  <div class="results" bind:this={results}>
    {#if !items.length}<div class="empty small">Ничего не найдено</div>{/if}
    {#each groups as group}
      {#if group.items.length}
        <div class="nav-label">{group.label}</div>
        {#each group.items as item (item.path)}
          <button
            class={['menu-item w-full', { selected: items[current] === item }]}
            onmousemove={() => (current = items.indexOf(item))}
            onfocus={() => (current = items.indexOf(item))}
            onclick={() => pick(item.path)}
          >
            <span class="result-icon"
              >{#if item.resource}<Pixel
                  kind={item.resource.kind}
                  running={item.resource.running}
                />{:else if item.icon}<item.icon size={17} />{/if}</span
            >
            <span class="truncate">{item.title}</span>{#if items[current] === item}<CornerDownLeft
                class="ml-auto"
              />{/if}
          </button>
        {/each}
      {/if}
    {/each}
  </div>
  <div class="search-help">
    <kbd><ArrowUp /></kbd><kbd><ArrowDown /></kbd>Выбрать<kbd><CornerDownLeft /></kbd>Открыть
  </div>
</Modal>
