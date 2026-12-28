<script lang="ts">
  import { onMount } from 'svelte'
  import { goto } from '$app/navigation'
  import { Plus, Copy } from '@lucide/svelte'
  import { request, message } from '$lib/api'
  import { cloud } from '$lib/cloud.svelte'
  import { date, dimensions, labels, quantity } from '$lib/limits'
  import type { Directory, Member, Invitation } from '$lib/generated/api'
  import Heading from '$lib/components/Heading.svelte'
  import Modal from '$lib/components/Modal.svelte'
  const app = cloud()
  let data = $state<Directory>(),
    error = $state(''),
    issue = $state(''),
    busy = $state(false)
  let dialog = $state<'invite' | 'edit' | 'revoke'>(),
    selected = $state<Member | Invitation>()
  let result = $state<{ link: string; expiresAt: number }>(),
    copied = $state(false)
  const fields = { cpu: 'Ядра vCPU', ram: 'Память, ГБ', disk: 'Диск и S3, ГБ', count: 'Ресурсы' }
  async function load() {
    try {
      data = await request<Directory>('access')
      error = ''
    } catch (e) {
      error = message(e)
    }
  }
  onMount(() => {
    if (!app.state.profile.owner) {
      goto('/', { replaceState: true })
      return
    }
    load()
    function sync() {
      if (!document.hidden) load()
    }
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  })
  function open(action: typeof dialog, item?: Member | Invitation) {
    selected = item
    dialog = action
    issue = ''
    result = undefined
    copied = false
  }
  function close() {
    dialog = undefined
  }
  async function save(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const limits = Object.fromEntries(dimensions.map((k) => [k, Number(form.get(k))]))
    busy = true
    issue = ''
    try {
      if (dialog === 'invite')
        result = await request<{ link: string; expiresAt: number }>('access/invite', {
          email: form.get('email'),
          limits,
        })
      else {
        await request(dialog === 'edit' ? 'access/limits' : 'access/revoke', { id: selected?.id, limits })
        close()
      }
      await load()
      if (!result) app.refresh().catch((e) => (error = message(e)))
    } catch (e) {
      issue = message(e)
    } finally {
      busy = false
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(result!.link)
      copied = true
    } catch {
      issue = 'Выделите ссылку и скопируйте вручную.'
    }
  }
</script>

{#if app.state.profile.owner}
  <Heading title="Пользователи"
    ><button class="btn primary" onclick={() => open('invite')}><Plus size={16} />Пригласить</button></Heading
  >
  {#if error}<p role="alert">{error} <button class="inline-link" onclick={load}>Обновить</button></p>{/if}
  {#if data}
    <section class="panel access-list">
      {#each data.members as member}
        <article>
          <div class="person">
            <h2>{member.name}</h2>
            <p>{member.email}{member.owner ? ' · Владелец' : ''}</p>
          </div>
          <dl>
            {#each dimensions as key}<div>
                <dt>{labels[key]}</dt>
                <dd>{member.usage[key].toLocaleString('ru-RU')} / {quantity(member.limits[key], key)}</dd>
              </div>{/each}
          </dl>
          <button
            class="btn outline compact"
            aria-label="Лимиты: {member.email}"
            onclick={() => open('edit', member)}>Лимиты</button
          >
        </article>
      {/each}
    </section>
    {#if data.invitations.length}
      <section class="pending">
        <h2 class="section-heading">Приглашения</h2>
        <div class="panel access-list">
          {#each data.invitations as invite}
            <article>
              <div class="person">
                <strong>{invite.email}</strong>
                <p>До {date(invite.expiresAt)}</p>
              </div>
              <dl>
                {#each dimensions as key}<div>
                    <dt>{labels[key]}</dt>
                    <dd>{quantity(invite.limits[key], key)}</dd>
                  </div>{/each}
              </dl>
              <button
                class="btn outline compact"
                aria-label="Отозвать: {invite.email}"
                onclick={() => open('revoke', invite)}>Отозвать</button
              >
            </article>
          {/each}
        </div>
      </section>
    {/if}
  {:else if !error}<p role="status">Загрузка…</p>{/if}
  {#if dialog}
    <Modal
      title={result
        ? 'Ссылка готова'
        : dialog === 'edit'
          ? 'Изменить лимиты'
          : dialog === 'invite'
            ? 'Пригласить друга'
            : 'Отозвать приглашение?'}
      {close}
      {busy}
    >
      {#if result}
        <div class="stack">
          <p class="muted">
            Передайте ссылку лично. Она действует до {date(result.expiresAt)} и показывается только сейчас.
          </p>
          <label class="field"
            >Ссылка приглашения<input
              readonly
              value={result.link}
              onfocus={(e) => e.currentTarget.select()}
            /></label
          >
          <button class="btn primary" onclick={copy}
            ><Copy size={16} />{copied ? 'Ссылка скопирована' : 'Копировать ссылку'}</button
          >
          <button class="btn subtle" onclick={close}>Готово</button>
        </div>
      {:else}
        <form class="stack" onsubmit={save}>
          {#if dialog === 'revoke'}
            <p>По ссылке для {selected?.email} больше нельзя будет зарегистрироваться.</p>
          {:else}
            {#if dialog === 'invite'}
              <p class="note">
                Ссылка подойдёт только для указанной почты. Лимиты можно изменить после регистрации.
              </p>
              <label class="field"
                >Электронная почта<input
                  type="email"
                  name="email"
                  autocomplete="off"
                  required
                  maxlength="254"
                /></label
              >
            {:else}<p class="muted">{selected?.email}</p>{/if}
            <div class="limit-fields">
              {#each dimensions as key}
                <label class="field"
                  >{fields[key]}<input
                    type="number"
                    name={key}
                    min="0"
                    max={app.config.maximum[key]}
                    step={key === 'ram' ? 0.5 : 1}
                    value={(selected?.limits ?? app.config.defaults)[key]}
                    required
                  /></label
                >
              {/each}
            </div>
          {/if}
          <div class="modal-actions">
            <button type="button" class="btn subtle" disabled={busy} onclick={close}>Отмена</button>
            <button class="btn {dialog === 'revoke' ? 'danger' : 'primary'}" disabled={busy}
              >{dialog === 'revoke' ? 'Отозвать' : dialog === 'edit' ? 'Сохранить' : 'Создать ссылку'}</button
            >
          </div>
        </form>
      {/if}
      {#if issue}<p role="alert">{issue}</p>{/if}
    </Modal>
  {/if}
{/if}
