<script lang="ts">
  import { ChevronLeft, ChevronRight } from '@lucide/svelte'
  let { index, count, change }: { index: number; count: number; change: (n: number) => void } = $props()
</script>

{#if count > 1}
  <div class="pagination">
    <button
      class="icon-btn"
      aria-label="Предыдущая страница"
      disabled={!index}
      onclick={() => change(index - 1)}><ChevronLeft /></button
    >
    {index + 1} / {count}
    <button
      class="icon-btn"
      aria-label="Следующая страница"
      disabled={index + 1 >= count}
      onclick={() => change(index + 1)}><ChevronRight /></button
    >
  </div>
{/if}
