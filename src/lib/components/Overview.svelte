<script lang="ts">
  import { page } from '$app/state'
  import { goto } from '$app/navigation'
  import { DropdownMenu } from 'bits-ui'
  import {
    Plus,
    ChevronDown,
    ArrowRight,
    SlidersHorizontal,
    List,
    LayoutGrid,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    Check,
  } from '@lucide/svelte'
  import type { Kind, Resource } from '$lib/generated/api'
  import { cloud } from '$lib/cloud.svelte'
  import Heading from './Heading.svelte'
  import Meters from './Meters.svelte'
  import Menu from './Menu.svelte'
  import Pixel from './Pixel.svelte'
  import Address from './Address.svelte'
  import Actions from './Actions.svelte'
  import Pagination from './Pagination.svelte'
  const app = cloud()
  let kind = $derived(page.params.kind as Kind | undefined)
  let params = $derived(page.url.searchParams)
  let filters = $derived([
    { key: 'all', title: kind ? 'Все статусы' : 'Все типы' },
    ...(kind ? [] : app.kinds.map((k) => ({ key: k, title: app.catalog[k].plural }))),
    { key: 'active', title: 'Активные' },
    { key: 'off', title: 'Остановленные' },
  ])
  let filter = $derived(filters.find((f) => f.key === params.get('filter')) ?? filters[0])
  let sort = $derived(params.get('sort'))
  let grid = $state(localStorage.getItem('view') === 'grid')
  let all = $derived(app.state.resources.filter((r) => !kind || r.kind === kind))
  let results = $derived.by(() => {
    const key = filter.key
    const filtered = all.filter(
      (r) => key === 'all' || key === r.kind || key === (r.running ? 'active' : 'off'),
    )
    if (sort) filtered.sort((a, b) => a.name.localeCompare(b.name, 'ru') * (sort === 'asc' ? 1 : -1))
    return filtered
  })
  let count = $derived(Math.ceil(results.length / 10))
  let index = $derived(Math.max(0, Math.min(count - 1, (parseInt(params.get('page') ?? '') || 1) - 1)))
  let rows = $derived(results.slice(index * 10, index * 10 + 10))
  $effect(() => {
    if (kind && !app.kinds.includes(kind)) {
      goto('/', { replaceState: true })
      return
    }
    if (page.url.pathname === '/' || page.url.pathname.startsWith('/services/'))
      app.back = page.url.pathname + page.url.search
  })
  function change(key: string, value?: string) {
    const url = new URL(page.url)
    if (key !== 'page') url.searchParams.delete('page')
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
    goto(url, { replaceState: true, keepFocus: true, noScroll: true })
  }
</script>

{#snippet name(r: Resource)}
  <a class="min-w-0" href={'/resource/' + r.id}>
    <span class="name-cell"
      ><Pixel kind={r.kind} running={r.running} /><span class="min-w-0">
        <strong class="truncate block" title={r.name}>{r.name}</strong><small
          >{app.catalog[r.kind].title}</small
        >
      </span></span
    >
  </a>
{/snippet}
{#snippet status(r: Resource)}
  <span class={['status', { on: r.running }]}><i></i>{r.running ? 'Активен' : 'Остановлен'}</span>
{/snippet}
<Heading title={kind && app.kinds.includes(kind) ? app.catalog[kind].plural : 'Обзор'}>
  {#if kind}
    <a class="btn primary" href={'/create?type=' + kind}><Plus size={18} />Создать ресурс</a>
  {:else if all.length}
    <Menu styleClass="btn primary create-btn">
      {#snippet trigger()}<Plus size={18} />Создать ресурс<ChevronDown size={15} />{/snippet}
      {#each app.kinds as k}
        <DropdownMenu.Item
          class="menu-item"
          onSelect={() => {
            goto('/create?type=' + k)
          }}><Pixel kind={k} />{app.catalog[k].title}</DropdownMenu.Item
        >
      {/each}
    </Menu>
  {/if}
</Heading>
{#if !kind}
  <section class="panel account-usage">
    <h2>Лимиты аккаунта <span>Все проекты</span></h2>
    <Meters limits={app.state.limits} usage={app.state.usage} />
  </section>
{/if}
{#if !all.length}
  {#if kind}
    <div class="empty panel mesh" data-kind={kind}><Pixel {kind} />Здесь пока нет ресурсов</div>
  {:else}
    <section>
      <h2 class="section-heading">Создать ресурс</h2>
      <div class="service-picker">
        {#each app.kinds as k}
          <a class="panel mesh" data-kind={k} href={'/create?type=' + k}>
            <Pixel kind={k} />
            <div>
              <h3>{app.catalog[k].title}</h3>
              <p class="muted">{k === 'storage' ? 'Файлы и копии' : app.catalog[k].options[0]}</p>
            </div>
            <ArrowRight size={20} />
          </a>
        {/each}
      </div>
    </section>
  {/if}
{:else}
  <section class="resource-list">
    <div class="section-heading">
      <h2>{kind ? 'Ресурсы' : 'Мои ресурсы'} <span class="count">{results.length}</span></h2>
      <div class="toolbar">
        <Menu styleClass="btn outline compact" label={'Фильтр: ' + filter.title}>
          {#snippet trigger()}<SlidersHorizontal size={15} />{filter.title}<ChevronDown size={14} />{/snippet}
          {#each filters as item}
            <DropdownMenu.Item
              class="menu-item"
              onSelect={() => change('filter', item.key === 'all' ? undefined : item.key)}
              >{item.title}{#if item === filter}<Check class="ml-auto" />{/if}</DropdownMenu.Item
            >
          {/each}
        </Menu>
        <div class="segmented">
          {#each [List, LayoutGrid] as Icon, i}
            <button
              aria-pressed={grid === !!i}
              aria-label={i ? 'Плитка' : 'Список'}
              onclick={() => {
                grid = !!i
                localStorage.setItem('view', grid ? 'grid' : 'list')
              }}><Icon size={16} /></button
            >
          {/each}
        </div>
      </div>
    </div>
    {#if !rows.length}
      <div class="empty panel">
        <h3>Ничего не найдено</h3>
        <button class="btn subtle" onclick={() => change('filter')}>Сбросить фильтр</button>
      </div>
    {:else if grid}
      <div class="resource-grid">
        {#each rows as r (r.id)}
          <article class="panel service-card mesh" data-kind={r.kind}>
            <div class="flex justify-between gap-2">{@render name(r)}<Actions {r} /></div>
            <div class="flex justify-between gap-2 flex-wrap">
              <span class="muted">{r.option}</span>{@render status(r)}
            </div>
            <div class="flex justify-between gap-2 flex-wrap">
              <Address value={r.address} /><span class="muted">{app.capacity(r).spec}</span>
            </div>
          </article>
        {/each}
      </div>
    {:else}
      <div class="panel table-panel">
        <table class="resource-table">
          <thead
            ><tr>
              <th aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : 'none'}>
                <button
                  onclick={() =>
                    change('sort', sort === 'asc' ? 'desc' : sort === 'desc' ? undefined : 'asc')}
                  >Название
                  {#if sort === 'asc'}<ArrowUp size={13} />{:else if sort === 'desc'}<ArrowDown
                      size={13}
                    />{:else}<ArrowUpDown size={13} />{/if}
                </button>
              </th>
              <th>Статус</th><th class="platform-col">Платформа</th><th class="address-col">Адрес</th><th
                class="size-col">Размер</th
              ><th><span class="sr-only">Действия</span></th>
            </tr></thead
          >
          <tbody>
            {#each rows as r (r.id)}
              <tr
                ><td>{@render name(r)}</td><td>{@render status(r)}</td><td class="platform-col">{r.option}</td
                >
                <td class="address-col"><Address value={r.address} /></td><td class="size-col"
                  >{app.capacity(r).title}</td
                ><td><Actions {r} /></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
    <Pagination {index} {count} change={(i) => change('page', i ? String(i + 1) : undefined)} />
  </section>
{/if}
