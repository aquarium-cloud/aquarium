<script lang="ts">
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { ChevronDown } from '@lucide/svelte'
  import { message } from '$lib/api'
  import { cloud } from '$lib/cloud.svelte'
  import { allocated, excess } from '$lib/limits'
  import type { Kind } from '$lib/generated/api'
  import Heading from '$lib/components/Heading.svelte'
  import Back from '$lib/components/Back.svelte'
  import Meters from '$lib/components/Meters.svelte'
  import Plans from '$lib/components/Plans.svelte'
  import Pixel from '$lib/components/Pixel.svelte'
  const app = cloud()
  let kind = $state<Kind>(app.kinds.find((k) => k === page.url.searchParams.get('type')) ?? 'server')
  let item = $derived(app.catalog[kind])
  let name = $state(''),
    plan = $state(0),
    option = $derived(item.options[0]),
    error = $state(''),
    busy = $state(false)
  let after = $derived(allocated(app.state.usage, item.plans[plan]))
  let over = $derived(excess(after, app.state.limits))
  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (busy || over) return
    busy = true
    try {
      const state = await app.perform({ type: 'create', config: { kind, name, plan, option } })
      const created = state.resources.find((r) => r.name === name.trim())
      await goto(created ? '/resource/' + created.id : app.back, { replaceState: true })
    } catch (e) {
      error = message(e)
    } finally {
      busy = false
    }
  }
</script>

<Back /><Heading title="Создать ресурс" />
<form class="config-layout" onsubmit={submit}>
  <section class="panel form-panel stack">
    <fieldset>
      <legend>Тип ресурса</legend>
      <div class="kind-picker">
        {#each app.kinds as k}
          <button
            type="button"
            aria-pressed={kind === k}
            onclick={() => {
              kind = k
              plan = 0
              error = ''
            }}><Pixel kind={k} />{app.catalog[k].title}</button
          >
        {/each}
      </div>
    </fieldset>
    <label class="field"
      >Название ресурса<input required bind:value={name} placeholder={item.example} maxlength="40" /></label
    >
    {#if item.options.length > 1}
      <label class="field"
        >{kind === 'server' ? 'Операционная система' : kind === 'database' ? 'СУБД' : 'Среда выполнения'}
        <span class="select"
          ><select bind:value={option}
            >{#each item.options as value}<option {value}>{value}</option>{/each}</select
          ><ChevronDown /></span
        >
      </label>
    {/if}
    <Plans {kind} bind:plan />
  </section>
  <aside class="panel form-panel stack order mesh" data-kind={kind}>
    <h2>После создания</h2>
    <div class="order-line">Проект<strong>{app.state.project.name}</strong></div>
    <div class="order-line">Локация<strong>Москва</strong></div>
    <Meters limits={app.state.limits} usage={after} />
    {#if over}<p role="alert">Не хватает лимита: {over}. Уменьшите размер или обратитесь к владельцу.</p>{/if}
    {#if error}<p role="alert">{error}</p>{/if}
    <button class="btn primary" disabled={busy || !!over}>{busy ? 'Создаём…' : 'Создать ресурс'}</button>
  </aside>
</form>
