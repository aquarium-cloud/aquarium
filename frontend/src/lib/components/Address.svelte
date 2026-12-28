<script lang="ts">
  import { Check, Copy } from '@lucide/svelte'
  let { value }: { value: string } = $props()
  let copied = $state(false),
    failed = $state(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      copied = true
      failed = false
      setTimeout(() => (copied = false), 1600)
    } catch {
      failed = true
    }
  }
</script>

<button class="copy" aria-label="Скопировать адрес {value}" title={value} onclick={copy}>
  <span class="truncate">{value}</span>{#if copied}<Check size={14} />{:else}<Copy size={14} />{/if}
</button>
{#if failed}<small role="alert">Скопируйте адрес вручную</small>{/if}
