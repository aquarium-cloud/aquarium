<script lang="ts">
  import { History, ArrowDown, ArrowUp, Search } from '@lucide/svelte'
  import type { EventItem } from '$lib/generated/api'
  import { date } from '$lib/limits'
  import Pagination from './Pagination.svelte'
  let { events, title }: { events: EventItem[]; title: string } = $props()
  let filter = $state(''),
    asc = $state(false),
    index = $state(0)
  let rows = $derived.by(() => {
    const matches = events.filter((e) =>
      `${e.title} ${e.description}`.toLowerCase().includes(filter.toLowerCase()),
    )
    return asc ? matches.reverse() : matches
  })
</script>

<section class="history">
  <div class="section-heading">
    <h2>{title}</h2>
    {#if events.length > 1}<label class="mini-search"
        ><Search size={16} /><input
          aria-label="Найти операцию"
          placeholder="Найти операцию"
          type="search"
          bind:value={filter}
          oninput={() => (index = 0)}
        /></label
      >{/if}
  </div>
  <div class="table-panel panel">
    {#if events.length}
      <table class="history-table" aria-label={title}>
        <thead
          ><tr
            ><th>Операция</th><th aria-sort={asc ? 'ascending' : 'descending'}
              ><button
                onclick={() => {
                  asc = !asc
                  index = 0
                }}
                >Дата {#if asc}<ArrowUp size={13} />{:else}<ArrowDown size={13} />{/if}</button
              ></th
            ></tr
          ></thead
        >
        <tbody>
          {#each rows.slice(index * 8, index * 8 + 8) as item}
            <tr
              ><td
                ><div class="name-cell">
                  <span class="service-icon"><History size={18} /></span>
                  <div class="min-w-0">
                    <strong>{item.title}</strong><small>{item.description}</small><small class="mobile-date"
                      >{date(item.createdAt)}</small
                    >
                  </div>
                </div></td
              ><td>{date(item.createdAt)}</td></tr
            >
          {/each}
        </tbody>
      </table>
    {/if}
    {#if !rows.length}<p class="empty small">{filter ? 'Ничего не найдено' : 'Операций пока нет'}</p>{/if}
    <Pagination {index} count={Math.ceil(rows.length / 8)} change={(i) => (index = i)} />
  </div>
</section>
