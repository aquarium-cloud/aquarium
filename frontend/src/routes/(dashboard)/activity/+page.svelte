<script lang="ts">
  import { Download } from '@lucide/svelte'
  import { cloud } from '$lib/cloud.svelte'
  import { date } from '$lib/limits'
  import Heading from '$lib/components/Heading.svelte'
  import History from '$lib/components/History.svelte'
  const app = cloud()
  function download() {
    const rows = app.state.events.map((e) =>
      [date(e.createdAt), e.title, e.description].map((s) => `"${s.replaceAll('"', '""')}"`).join(';'),
    )
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(['\ufeffДата;Операция;Описание\r\n', rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
    )
    a.download = 'aquasphere-activity.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
</script>

<Heading title="История событий">
  {#if app.state.events.length}<button class="btn outline" onclick={download}
      ><Download size={16} />Скачать CSV</button
    >{/if}
</Heading>
<History title="Все события" events={app.state.events} />
