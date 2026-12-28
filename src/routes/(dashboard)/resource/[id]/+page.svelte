<script lang="ts">
  import { page } from '$app/state'
  import { cloud } from '$lib/cloud.svelte'
  import { date } from '$lib/limits'
  import Actions from '$lib/components/Actions.svelte'
  import Heading from '$lib/components/Heading.svelte'
  import History from '$lib/components/History.svelte'
  import Pixel from '$lib/components/Pixel.svelte'
  import Address from '$lib/components/Address.svelte'
  import Back from '$lib/components/Back.svelte'
  const app = cloud()
  let r = $derived(app.state.resources.find((r) => r.id === page.params.id))
</script>

<Back />
{#if r}
  <Heading title={r.name}><Actions {r} extended /></Heading>
  <section class="panel form-panel resource-details mesh" data-kind={r.kind}>
    <div class="flex justify-between items-center flex-wrap gap-3">
      <h2 class="flex items-center gap-3">
        <Pixel kind={r.kind} running={r.running} />{app.catalog[r.kind].title}
      </h2>
      <span class={['status', { on: r.running }]}><i></i>{r.running ? 'Активен' : 'Остановлен'}</span>
    </div>
    <dl class="detail-grid">
      <div>
        <dt>Локация</dt>
        <dd>Москва</dd>
      </div>
      <div>
        <dt>Адрес</dt>
        <dd><Address value={r.address} /></dd>
      </div>
      <div>
        <dt>Платформа</dt>
        <dd>{r.option}</dd>
      </div>
      <div>
        <dt>Размер {app.capacity(r).title}</dt>
        <dd>{app.capacity(r).spec}</dd>
      </div>
      <div>
        <dt>Создан</dt>
        <dd>{date(r.createdAt)}</dd>
      </div>
      <div>
        <dt>Режим</dt>
        <dd>Тестовый</dd>
      </div>
    </dl>
  </section>
  {#key r.id}<History
      events={app.state.events.filter((e) => e.resourceId === page.params.id)}
      title="История ресурса"
    />{/key}
{:else}<Heading title="Ресурс не найден" />{/if}
