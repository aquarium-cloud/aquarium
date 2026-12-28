<script lang="ts">
  import { onMount } from 'svelte'
  import { page } from '$app/state'
  import { goto } from '$app/navigation'
  import { ArrowLeft } from '@lucide/svelte'
  import { request, message } from '$lib/api'
  import Password from './Password.svelte'
  import Wave from './Wave.svelte'
  import Brand from './Brand.svelte'
  import Theme from './Theme.svelte'
  let { mode }: { mode: 'login' | 'register' | 'forgot' | 'reset' } = $props()
  let email = $state(page.state.email ?? ''),
    code = $state(''),
    error = $state(''),
    busy = $state(false),
    sent = $state(false)
  let grant = $state<{ owner: boolean }>()
  let delivery = $state('disabled')
  let login = $derived(mode === 'login')
  let invite = $derived(mode === 'register' && !grant)
  let title = $derived(
    login
      ? 'Вход в аккаунт'
      : invite
        ? 'Приглашение'
        : grant
          ? 'Создать аккаунт'
          : mode === 'reset'
            ? 'Новый пароль'
            : sent
              ? 'Проверьте почту'
              : 'Сброс пароля',
  )
  async function check(value: string) {
    code = value.trim().split('#').at(-1) ?? ''
    if (!/^[\w-]{43}$/.test(code)) throw new Error('Проверьте ссылку или код приглашения.')
    grant = await request<{ owner: boolean }>('invitation', { token: code })
  }
  onMount(() => {
    if (mode === 'register' && location.hash) {
      busy = true
      check(location.hash)
        .catch((e) => (error = message(e)))
        .finally(() => (busy = false))
    }
    if (login || mode === 'forgot')
      request<{ delivery: string }>('recovery')
        .then((r) => (delivery = r.delivery))
        .catch(() => (delivery = 'disabled'))
  })
  async function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault()
    if (busy) return
    error = ''
    busy = true
    const form = new FormData(event.currentTarget)
    const password = form.get('password')
    try {
      if (invite) await check(code)
      else if (mode === 'forgot') {
        await request('auth/request-password-reset', { email })
        sent = true
      } else if (mode === 'reset') {
        if (password !== form.get('confirm')) throw new Error('Пароли не совпадают.')
        await request('auth/reset-password', { token: location.hash.slice(1), newPassword: password })
        await goto('/login', { replaceState: true })
      } else {
        if (grant) await request('register', { token: code, email, name: form.get('name'), password })
        try {
          await request('auth/sign-in/email', {
            email,
            password,
            rememberMe: !!grant || form.has('remember'),
          })
        } catch (e) {
          if (grant) {
            await goto('/login', { replaceState: true })
            return
          }
          throw e
        }
        localStorage.removeItem('project')
        await goto('/', { replaceState: true })
      }
    } catch (e) {
      error = message(e)
    } finally {
      busy = false
    }
  }
</script>

<svelte:head><title>{title} · Aquasphere</title></svelte:head>
<main class="auth-page">
  <Wave />
  <div class="auth-body panel mesh">
    <header class="flex items-center justify-between"><Brand /><Theme /></header>
    <h1>{title}</h1>
    {#if sent}
      <p class="muted">
        Если аккаунт существует, ссылка для смены пароля отправлена. Она действует 30 минут.
      </p>
      {#if delivery === 'local'}<p class="note">Локальная почта: каталог data/mail на сервере.</p>{/if}
    {:else}
      <form class="auth-form" method="post" onsubmit={submit}>
        {#if invite}
          <p class="muted">Введите приглашение от владельца хостинга.</p>
          <label class="field"
            >Ссылка или код приглашения<input
              bind:value={code}
              required
              autocomplete="off"
              disabled={busy}
            /></label
          >
        {:else if mode === 'reset'}
          <Password label="Новый пароль" /><Password label="Повторите пароль" name="confirm" />
        {:else}
          {#if grant}
            <p class="muted text-sm">
              {grant.owner
                ? 'Вы создаёте аккаунт владельца. Укажите свою почту для входа в панель.'
                : 'Укажите почту, для которой создано приглашение.'}
            </p>
            <label class="field"
              >Имя<input
                name="name"
                required
                maxlength="60"
                placeholder="Ваше имя"
                autocomplete="name"
              /></label
            >
          {/if}
          <label class="field"
            >Электронная почта<input
              type="email"
              name="email"
              bind:value={email}
              required
              maxlength="254"
              autocomplete="email"
              placeholder="you@example.com"
            /></label
          >
          {#if mode !== 'forgot'}<Password current={login} />{/if}
          {#if login}
            <div class="auth-options">
              <label class="check"><input type="checkbox" name="remember" checked />Запомнить меня</label>
              {#if delivery !== 'disabled'}<a
                  class="inline-link"
                  href="/forgot-password"
                  onclick={(e) => {
                    e.preventDefault()
                    goto('/forgot-password', { state: { email } })
                  }}>Забыли пароль?</a
                >{/if}
            </div>
          {/if}
        {/if}
        {#if error}<p role="alert">{error}</p>{/if}
        <button class="btn primary" disabled={busy}
          >{login
            ? 'Войти'
            : invite
              ? 'Продолжить'
              : grant
                ? 'Создать аккаунт'
                : mode === 'forgot'
                  ? 'Отправить ссылку'
                  : 'Сохранить пароль'}</button
        >
      </form>
    {/if}
    <footer class="auth-footer">
      {#if login}<p class="muted">Есть приглашение? <a class="inline-link" href="/register">Ввести код</a></p>
      {:else if grant}<p class="muted">Уже есть аккаунт? <a class="inline-link" href="/login">Войти</a></p>
      {:else}<a href="/login" class="back"><ArrowLeft />Вернуться ко входу</a>{/if}
    </footer>
  </div>
</main>
