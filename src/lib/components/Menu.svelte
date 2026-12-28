<script lang="ts">
  import type { Snippet } from 'svelte'
  import { DropdownMenu } from 'bits-ui'
  let {
    trigger,
    children,
    label,
    styleClass = 'icon-btn',
    start = false,
    inline = false,
  }: {
    trigger: Snippet
    children: Snippet
    label?: string
    styleClass?: string
    start?: boolean
    inline?: boolean
  } = $props()
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class={styleClass} aria-label={label}>{@render trigger()}</DropdownMenu.Trigger>
  <DropdownMenu.Portal disabled={inline}>
    <DropdownMenu.Content
      class="menu"
      align={start ? 'start' : 'end'}
      sideOffset={7}
      collisionPadding={10}
      preventScroll={false}
    >
      {@render children()}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
