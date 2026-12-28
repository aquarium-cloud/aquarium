<script lang="ts">
  import { goto } from '$app/navigation'
  import { DropdownMenu } from 'bits-ui'
  import { Ellipsis, Play, Square, SlidersHorizontal, Pencil, Trash2, Box } from '@lucide/svelte'
  import type { Resource, Command } from '$lib/generated/api'
  import { allocated, excess } from '$lib/limits'
  import { message } from '$lib/api'
  import { cloud } from '$lib/cloud.svelte'
  import Menu from './Menu.svelte'
  import Modal from './Modal.svelte'
  import Plans from './Plans.svelte'
  let { r, extended = false }: { r: Resource; extended?: boolean } = $props()
  const app = cloud()
  const labels = {
    start: 'Запустить',
    stop: 'Остановить',
    delete: 'Удалить',
    rename: 'Переименовать',
    changePlan: 'Изменить размер',
  }
  type Action = keyof typeof labels
  let toggle = $derived<'start' | 'stop'>(r.running ? 'stop' : 'start')
  let action = $state<Action>(),
    name = $state(''),
    plan = $state(0),
    busy = $state(false),
    error = $state('')
  let over = $derived(
    action === 'changePlan'
      ? excess(allocated(app.state.usage, app.catalog[r.kind].plans[plan], app.capacity(r)), app.state.limits)
      : '',
  )
  function show(next: Action) {
    error = ''
    name = r.name
    plan = r.plan
    action = next
  }
  function close() {
    action = undefined
  }
  async function submit(e: SubmitEvent) {
    e.preventDefault()
    if (busy || !action || over) return
    const id = r.id
    const command: Command =
      action === 'rename'
        ? { type: action, id, name }
        : action === 'changePlan'
          ? { type: action, id, plan }
          : { type: action, id }
    busy = true
    try {
      await app.perform(command)
      close()
      if (command.type === 'delete' && extended) await goto(app.back, { replaceState: true })
    } catch (e) {
      error = message(e)
    } finally {
      busy = false
    }
  }
</script>

{#snippet power()}
  {#if r.running}<Square size={15} />{:else}<Play size={15} />{/if}{labels[toggle]}
{/snippet}
<div class="flex items-center gap-2">
  {#if extended}<button class="btn outline" onclick={() => show(toggle)}>{@render power()}</button>{/if}
  <Menu label="Действия: {r.name}" styleClass={extended ? 'icon-btn outline-btn' : 'icon-btn'}>
    {#snippet trigger()}<Ellipsis size={20} />{/snippet}
    {#if !extended}<DropdownMenu.Item
        class="menu-item"
        onSelect={() => {
          goto('/resource/' + r.id)
        }}><Box />Подробнее</DropdownMenu.Item
      >{/if}
    <DropdownMenu.Item class="menu-item" onSelect={() => show('changePlan')}
      ><SlidersHorizontal />Изменить размер</DropdownMenu.Item
    >
    <DropdownMenu.Item class="menu-item" onSelect={() => show('rename')}
      ><Pencil />Переименовать</DropdownMenu.Item
    >
    {#if !extended}<DropdownMenu.Item class="menu-item" onSelect={() => show(toggle)}
        >{@render power()}</DropdownMenu.Item
      >{/if}
    <DropdownMenu.Separator class="menu-separator" />
    <DropdownMenu.Item class="menu-item danger-text" onSelect={() => show('delete')}
      ><Trash2 />Удалить</DropdownMenu.Item
    >
  </Menu>
</div>
{#if action}
  <Modal
    title={`${labels[action]}: ${r.name}`}
    {busy}
    {close}
    variant={action === 'changePlan' ? 'plan-dialog' : ''}
  >
    <form class="stack" onsubmit={submit}>
      {#if action === 'rename'}
        <label class="field">Новое имя<input bind:value={name} maxlength="40" required /></label>
      {:else if action === 'changePlan'}
        <Plans kind={r.kind} bind:plan />
        {#if over}<p role="alert">Не хватает лимита: {over}.</p>{/if}
      {:else}
        <p class="muted">
          {action === 'delete'
            ? 'Ресурс освободит место в лимитах. Восстановить его нельзя.'
            : action === 'stop'
              ? 'Выделенные мощности останутся за ресурсом.'
              : 'Ресурс запустится с текущими настройками.'}
        </p>
      {/if}
      {#if error}<p role="alert">{error}</p>{/if}
      <div class="modal-actions">
        <button type="button" class="btn subtle" disabled={busy} onclick={close}>Отмена</button>
        <button
          class="btn {action === 'delete' ? 'danger' : 'primary'}"
          disabled={busy || !name.trim() || !!over || (action === 'changePlan' && plan === r.plan)}
          >{labels[action]}</button
        >
      </div>
    </form>
  </Modal>
{/if}
