<script lang="ts">
  let { onclick }: { onclick?: () => void } = $props()
</script>

<a href="/" {onclick} class="brand" aria-label="Aquasphere"
  ><img alt="" src="/mark.svg" /><span>Aquasphere</span></a
>
