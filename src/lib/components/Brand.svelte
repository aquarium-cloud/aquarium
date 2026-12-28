<script lang="ts">
  let { onclick }: { onclick?: () => void } = $props()
</script>

<a href="/" {onclick} class="brand" aria-label="Aquarium"
  ><img alt="" src="/mark.svg" /><span>Aquarium</span></a
>
