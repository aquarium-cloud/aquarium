<script lang="ts">
  import type { Kind } from '$lib/generated/api'
  import { cloud } from '$lib/cloud.svelte'
  let { kind, plan = $bindable() }: { kind: Kind; plan: number } = $props()
  const app = cloud()
</script>

<fieldset class="plans">
  <legend>Размер</legend>
  {#each app.catalog[kind].plans as item, i}
    <label class="plan"
      ><input type="radio" name="plan" value={i} bind:group={plan} /><span class="grow"
        ><strong>{item.title}</strong><small>{item.spec}</small></span
      ></label
    >
  {/each}
</fieldset>
