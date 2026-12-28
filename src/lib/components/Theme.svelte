<script lang="ts">
  import { Moon, Sun } from '@lucide/svelte'
  let dark = $state(document.documentElement.dataset.theme === 'dark')
  function toggle() {
    dark = !dark
    const theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }
</script>

<button type="button" class="icon-btn" aria-label={dark ? 'Светлая тема' : 'Тёмная тема'} onclick={toggle}>
  {#if dark}<Sun size={20} />{:else}<Moon size={19} />{/if}
</button>
