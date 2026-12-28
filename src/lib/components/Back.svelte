<script lang="ts">
  import { ArrowLeft } from '@lucide/svelte'
  import { cloud } from '$lib/cloud.svelte'
  const app = cloud()
  let kind = $derived(app.kinds.find((k) => app.back.startsWith('/services/' + k)))
</script>

<a href={app.back} class="back" data-sveltekit-replacestate
  ><ArrowLeft />{kind ? app.catalog[kind].plural : 'Обзор'}</a
>
