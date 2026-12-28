<script lang="ts">
  import { page } from '$app/state'
</script>

<svelte:head><title>Ошибка · Aquasphere</title></svelte:head>
<main class="center-screen">
  <h1>{page.error?.message ?? 'Страница не найдена'}</h1>
  <a class="btn primary" href="/">К обзору</a>
</main>
