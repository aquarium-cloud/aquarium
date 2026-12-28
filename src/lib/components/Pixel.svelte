<script lang="ts">
  import type { Kind } from '$lib/generated/api'
  import { resourceIcons } from '$lib/navigation'
  let { kind, running }: { kind: Kind; running?: boolean } = $props()
  const Icon = $derived(resourceIcons[kind])
</script>

<span class="service-icon pixel-icon" data-kind={kind} data-running={running} aria-hidden="true">
  <Icon />
</span>
