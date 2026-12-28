<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import { X } from '@lucide/svelte'
  let {
    title,
    close,
    children,
    variant = '',
    busy = false,
  }: { title: string; close: () => void; children: Snippet; variant?: string; busy?: boolean } = $props()
  let dialog: HTMLDialogElement
  const id = $props.id()
  onMount(() => {
    const previous = document.activeElement
    dialog.showModal()
    const field = dialog.querySelector<HTMLInputElement>('input:checked, input:not([type=radio])')
    field?.focus()
    return () => {
      dialog.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  })
</script>

<dialog
  bind:this={dialog}
  class="modal {variant}"
  aria-labelledby={id}
  oncancel={(e) => {
    e.preventDefault()
    if (!busy) close()
  }}
>
  <div class="modal-heading">
    <h2 {id}>{title}</h2>
    <button class="icon-btn" disabled={busy} aria-label="Закрыть" onclick={close}><X size={18} /></button>
  </div>
  {@render children()}
</dialog>

<style>
  dialog {
    margin: 0;
    color: var(--foreground);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 60%);
  }
  :global(html:has(dialog[open])) {
    overflow: hidden;
  }
</style>
