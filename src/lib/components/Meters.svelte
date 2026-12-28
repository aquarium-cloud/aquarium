<script lang="ts">
  import type { Limits } from '$lib/generated/api'
  import { dimensions, quantity, labels } from '$lib/limits'
  let { usage, limits }: { usage: Limits; limits: Limits } = $props()
  let rows = $derived(dimensions.map((key) => ({ key, used: usage[key], limit: limits[key] })))
</script>

<dl class="meters">
  {#each rows as { key, used, limit }}
    <div class={{ over: used > limit }}>
      <dt>{labels[key]}</dt>
      <dd>
        <strong>{used.toLocaleString('ru-RU')}</strong> / {quantity(limit, key)}
        <span class="meter" aria-hidden="true"
          ><i style:width={`${limit ? Math.min(100, (used * 100) / limit) : used ? 100 : 0}%`}></i></span
        >
        <small>{limit >= used ? 'Свободно' : 'Не хватает'}: {quantity(Math.abs(limit - used), key)}</small>
      </dd>
    </div>
  {/each}
</dl>
