<script lang="ts">
  import { Eye, EyeOff } from '@lucide/svelte'
  let {
    label = 'Пароль',
    name = 'password',
    current = false,
  }: { label?: string; name?: string; current?: boolean } = $props()
  let shown = $state(false)
  const id = $props.id()
</script>

<div class="field">
  <label for={id}>{label}</label>
  <span class="password">
    <input
      {id}
      {name}
      type={shown ? 'text' : 'password'}
      required
      minlength="8"
      maxlength="128"
      autocomplete={current ? 'current-password' : 'new-password'}
      placeholder={current ? 'Введите пароль' : 'Минимум 8 символов'}
    />
    <button
      type="button"
      class="icon-btn"
      aria-controls={id}
      aria-label={shown ? 'Скрыть пароль' : 'Показать пароль'}
      onclick={() => (shown = !shown)}
    >
      {#if shown}<EyeOff size={17} />{:else}<Eye size={17} />{/if}
    </button>
  </span>
</div>
