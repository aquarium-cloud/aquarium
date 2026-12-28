<script lang="ts">
  import type { Snippet } from 'svelte'
  let { title, children }: { title: string; children?: Snippet } = $props()
</script>

<svelte:head><title>{title} · Aquasphere</title></svelte:head>
<div class="page-heading">
  <h1>{title}</h1>
  {@render children?.()}
</div>
