<script lang="ts">
  import { LogOut, Pencil } from '@lucide/svelte'
  import ProjectMark from '$lib/components/ProjectMark.svelte'
  import { cloud } from '$lib/cloud.svelte'
  import { request, message, logout } from '$lib/api'
  import Heading from '$lib/components/Heading.svelte'
  import Password from '$lib/components/Password.svelte'
  import ProjectModal from '$lib/components/ProjectModal.svelte'
  const app = cloud()
  let name = $state(app.state.profile.name),
    rename = $state(false),
    busy = $state(false),
    error = $state(''),
    status = $state('')
  async function save(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    busy = true
    status = ''
    error = ''
    try {
      if (data.has('current')) {
        await request('auth/change-password', {
          currentPassword: data.get('current'),
          newPassword: data.get('new'),
        })
        form.reset()
        status = 'Пароль изменён, другие сеансы завершены'
      } else {
        await request('auth/update-user', { name })
        await app.refresh()
        status = 'Имя сохранено'
      }
    } catch (e) {
      error = message(e)
    } finally {
      busy = false
    }
  }
</script>

<Heading title="Настройки"
  ><button class="btn outline" onclick={() => logout().catch((e) => (error = message(e)))}
    ><LogOut size={16} />Выйти</button
  ></Heading
>
{#if status}<p class="mb-4" role="status">{status}</p>{/if}
{#if error}<p class="mb-4" role="alert">{error}</p>{/if}
<div class="settings-grid">
  <form class="panel form-panel stack mesh" onsubmit={save}>
    <h2>Профиль</h2>
    <label class="field">Имя<input bind:value={name} maxlength="60" required /></label>
    <label class="field">Электронная почта<input value={app.state.profile.email} disabled /></label>
    <button
      class="btn primary self-start"
      disabled={busy || !name.trim() || name.trim() === app.state.profile.name}>Сохранить</button
    >
  </form>
  <form class="panel form-panel stack" method="post" onsubmit={save}>
    <h2>Безопасность</h2>
    <Password label="Текущий пароль" name="current" current />
    <Password label="Новый пароль" name="new" />
    <button class="btn primary self-start" disabled={busy}>Изменить пароль</button>
  </form>
  <section class="panel form-panel stack">
    <h2 class="flex items-center gap-3"><ProjectMark id={app.state.project.id} />Текущий проект</h2>
    <p class="muted break-all">{app.state.project.name}</p>
    <button class="btn outline self-start" onclick={() => (rename = true)}
      ><Pencil size={15} />Переименовать</button
    >
  </section>
</div>
{#if rename}<ProjectModal rename close={() => (rename = false)} />{/if}
