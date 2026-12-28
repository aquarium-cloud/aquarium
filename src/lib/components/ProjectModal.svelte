<script lang="ts">
  import { goto } from '$app/navigation'
  import { message } from '$lib/api'
  import { cloud } from '$lib/cloud.svelte'
  import Modal from './Modal.svelte'
  let { close, rename = false }: { close: () => void; rename?: boolean } = $props()
  const app = cloud()
  let name = $state(''),
    error = $state(''),
    busy = $state(false)
  import { onMount } from 'svelte'
  onMount(() => {
    if (rename) name = app.state.project.name
  })
  async function submit(e: SubmitEvent) {
    e.preventDefault()
    busy = true
    try {
      await app.perform({ type: rename ? 'renameProject' : 'addProject', name })
      close()
      if (!rename) await goto('/')
    } catch (e) {
      error = message(e)
    } finally {
      busy = false
    }
  }
</script>

<Modal title={rename ? 'Переименовать проект' : 'Новый проект'} {busy} {close}>
  <form class="stack" onsubmit={submit}>
    <label class="field"
      >Название проекта<input required maxlength="40" bind:value={name} placeholder="Новый проект" /></label
    >
    {#if error}<p role="alert">{error}</p>{/if}
    <button class="btn primary" disabled={!name.trim() || busy}
      >{rename ? 'Сохранить' : 'Создать проект'}</button
    >
  </form>
</Modal>
