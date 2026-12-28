<script lang="ts">
  let { id }: { id: string } = $props()
  function cells(id: string) {
    let seed = 0
    for (const char of id) seed = Math.imul(seed, 31) + char.charCodeAt(0)
    return Array.from({ length: 25 }, (_, i) => {
      const x = i % 5,
        y = Math.floor(i / 5)
      const shift = (y * 3 + Math.min(x, 4 - x)) * 2
      return { x: x + 1, y: y + 1, opacity: ((seed >>> shift) & 3) / 3 }
    })
  }
</script>

<svg class="project-mark" viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true">
  {#each cells(id) as { x, y, opacity }}
    <rect {x} {y} width="1" height="1" fill="currentColor" {opacity} />
  {/each}
</svg>
