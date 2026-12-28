import type { Kind } from '../../shared/cloud'

// Each sprite uses the same 24 × 24 grid, with light on the upper left.
const icons = {
  server: (
    <>
      <path fill="var(--px-top)" d="M1 6V5h2V4h2V3h2V2h16v4Z" />
      {[6, 12, 18].map((y) => (
        <g key={y} transform={`translate(0 ${y})`}>
          <path fill="var(--px-side)" d="M16 0h1v-1h2v-1h2v-1h2v4h-2v1h-2v1h-2v1h-1Z" />
          <path fill="var(--px-face)" d="M1 0h16v5H1z" />
          <path fill="var(--px-shade)" d="M1 4h16v1H1zM3 1h7v2H3z" />
          <path fill="var(--px-highlight)" d="M1 0h16v1H1z" />
          <path fill="var(--px-led)" d="M13 1h2v2h-2z" />
        </g>
      ))}
    </>
  ),
  database: (
    <>
      {[12, 6, 0].map((y) => (
        <g key={y} transform={`translate(0 ${y})`}>
          <path fill="var(--px-shade)" d="M3 5h18v4h-2v1h-3v1H8v-1H5V9H3z" />
          <path fill="var(--px-face)" d="M3 5h13v6H8v-1H5V9H3z" />
          <path fill="var(--px-side)" d="M14 5h4v5h-2v1h-2zM3 5h2v4H3z" />
          <path fill="var(--px-highlight)" d="M6 6h2v4H6z" />
          <path fill="var(--px-top)" d="M3 3h2V2h3V1h8v1h3v1h2v2h-2v1h-3v1H8V6H5V5H3z" />
        </g>
      ))}
      <path fill="var(--px-highlight)" d="M5 3h3V2h8v1H8v1H5z" />
      <path fill="var(--px-led)" d="M18 18h2v2h-2z" />
    </>
  ),
  storage: (
    <>
      <path fill="var(--px-top)" d="M2 6h2V5h2V4h2V3h2V2h4v1h2v1h2v1h2v1h2v5H2z" />
      <path fill="var(--px-face)" d="M2 7h2v1h2v1h2v1h2v1h2v12h-2v-1H8v-1H6v-1H4v-1H2z" />
      <path fill="var(--px-side)" d="M22 7h-2v1h-2v1h-2v1h-2v1h-2v12h2v-1h2v-1h2v-1h2v-1h2z" />
      <path fill="var(--px-highlight)" d="M2 7h2v1h2v1h2v1h2v1h2v1h-2v-1H8v-1H6V9H4V8H2z" />
      <path fill="var(--px-tape)" d="M6 4h2V3h2v1h2v1h2v1h2v1h2v1h2v1h-2v1h-2V9h-2V8h-2V7h-2V6H8V5H6z" />
      <path fill="var(--px-led)" d="M16 10h2V9h2v4h-2v1h-2z" />
      <path fill="var(--px-shade)" d="M4 15h2v1h2v2H6v-1H4z" />
    </>
  ),
  app: (
    <>
      <path fill="var(--px-side)" d="M2 4h20v1h1v15h-1v1H2v-1H1V5h1z" />
      <path fill="var(--px-top)" d="M2 3h20v1h1v4H1V4h1z" />
      <path fill="var(--px-face)" d="M1 8h1v11h20v1H1z" />
      <path fill="var(--px-shade)" d="M3 8h18v10H3zM3 5h2v1H3zM6 5h2v1H6z" />
      <path fill="var(--px-highlight)" d="M5 10h2v1h1v1h1v2H8v1H7v1H5v-2h1v-2H5z" />
      <path fill="var(--px-led)" d="M11 14h6v2h-6z" />
    </>
  ),
}

export function TypeIcon({ kind, running }: { kind: Kind; running?: boolean }) {
  return (
    <span className="service-icon pixel-icon" data-running={running} aria-hidden="true">
      <svg viewBox="0 0 24 24" shapeRendering="crispEdges">
        {icons[kind]}
      </svg>
    </span>
  )
}
