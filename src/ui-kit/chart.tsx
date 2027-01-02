import { h, type Child } from '../runtime.js'
import { uiComponent } from '../runtime.js'
let registered = false
function renderChart({
  title,
  values,
  type = 'bar',
  series = [],
  legend = true,
  tooltip = true,
  onReady,
  plugins,plot,
}: {
  title: string
  values: { name: string; value: number }[]
  type?: 'bar' | 'area' | 'line' | 'pie' | 'radar' | 'radial'
  series?: { label: string; values: number[] }[]
  legend?: boolean
  tooltip?: boolean
  plot?:Child
  plugins?: import('chart.js').Plugin[]
  onReady?: (chart: import('chart.js').Chart) => void
}) {
  const datasets = [{ label: title, values: values.map((v) => v.value) }, ...series]
  if (
    datasets.some((data) => data.values.length !== values.length || !data.values.every(Number.isFinite))
  )
    throw Error('Invalid chart values')
  function setup(container: HTMLElement) {
    let active = true
    let chart: import('chart.js').Chart | undefined
    const canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    container.append(canvas)
    const media = matchMedia('(prefers-color-scheme:dark)')
    const observer = new MutationObserver(() => draw())
    const draw = () => {
      if (!active || !chart) return
      const ink = getComputedStyle(container).color
      chart.options.color = ink
      for (const scale of Object.values(chart.options.scales ?? {}))
        if (scale?.ticks) scale.ticks.color = ink
      chart.update('none')
    }
    import('chart.js')
      .then(({ ArcElement, BarController, BarElement, CategoryScale, Chart, Filler, Legend, LinearScale, LineController, LineElement, PieController, PointElement, PolarAreaController, RadarController, RadialLinearScale, Tooltip }) => {
        if (!active) return
        if (!registered) {
          Chart.register(
            BarController,
            BarElement,
            LineController,
            LineElement,
            PointElement,
            Filler,
            PieController,
            ArcElement,
            RadarController,
            PolarAreaController,
            CategoryScale,
            LinearScale,
            RadialLinearScale,
            Legend,
            Tooltip,
          )
          registered = true
        }
        const colors = ['#7652e6', '#15867a', '#d25638', '#ba7500', '#557cda', '#b64786']
        const circular = type === 'pie' || type === 'radial'
        const ink = getComputedStyle(container).color
        chart = new Chart(canvas, {
          plugins: plugins ?? [],
          type: type === 'area' ? 'line' : type === 'radial' ? 'polarArea' : type,
          data: {
            labels: values.map((v) => v.name),
            datasets: datasets.map((s, i) => {
              const color = colors[i % colors.length]!
              return {
                label: s.label,
                data: s.values,
                backgroundColor: circular ? colors : type === 'area' ? color + '55' : color,
                borderColor: circular ? getComputedStyle(container).backgroundColor : color,
                fill: type === 'area',
              }
            }),
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            color: ink,
            plugins: { legend: { display: legend }, tooltip: { enabled: tooltip } },
          },
        })
        onReady?.(chart)
        observer.observe(document.documentElement, { attributeFilter: ['data-theme', 'class'] })
        media.addEventListener('change', draw)
        draw()
      })
      .catch(() => {
        container.hidden = true
        container.parentElement?.querySelector('details')?.setAttribute('open', '')
      })
    return () => {
      active = false
      observer.disconnect()
      media.removeEventListener('change', draw)
      chart?.destroy()
      canvas.remove()
    }
  }
  return (
    <figure class="tx-stack">
      <figcaption>{title}</figcaption>
      {plot??<div class="tx-plot" ref={setup} />}
      <details class="tx-disclosure">
        <summary>Dados do gráfico</summary>
        <section class="tx-scroll" aria-label={title} tabindex={0}>
          <table class="tx-table">
            <caption>{title}</caption>
            <thead>
              <tr>
                <th scope="col">Categoria</th>
                {datasets.map((s) => (
                  <th scope="col">{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {values.map((v, i) => (
                <tr>
                  <th scope="row">{v.name}</th>
                  {datasets.map((s) => (
                    <td>{s.values[i]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </details>
    </figure>
  )
}
export const Chart = uiComponent('chart', renderChart)
