import { useMemo, useState } from 'react'
import { EGYPT_RING, EGYPT_ATTRIBUTION } from '../data/egypt'
import { BAND_COLOURS, resolveCity, scoreBand, type CityPoint } from '../data/cities'
import { formatNumber } from './format'
import { useI18n } from '../i18n'

/**
 * Egypt as a chart, not a map screenshot: real coastline data, a thin graticule, edge rulers, and one
 * node per company at its own city. No satellite imagery, no map chrome, no library.
 */
export type MapCompany = {
  company: string
  city: string
  score: number
  opportunities: number
  runId: string
  topService?: string
}

const WIDTH = 660
const HEIGHT = 620
const PAD = 46

function project() {
  const lons = EGYPT_RING.map(([lon]) => lon)
  const lats = EGYPT_RING.map(([, lat]) => lat)
  const lon0 = Math.min(...lons)
  const lon1 = Math.max(...lons)
  const lat0 = Math.min(...lats)
  const lat1 = Math.max(...lats)
  const scale = Math.min((WIDTH - PAD * 2) / (lon1 - lon0), (HEIGHT - PAD * 2) / (lat1 - lat0))
  const offsetX = (WIDTH - (lon1 - lon0) * scale) / 2
  const offsetY = (HEIGHT - (lat1 - lat0) * scale) / 2
  return {
    lon0,
    lon1,
    lat0,
    lat1,
    scale,
    x: (lon: number) => offsetX + (lon - lon0) * scale,
    y: (lat: number) => offsetY + (lat1 - lat) * scale
  }
}

export default function EgyptMap({
  companies,
  selected,
  onSelect
}: {
  companies: MapCompany[]
  selected: string | null
  onSelect: (company: string | null) => void
}) {
  const { locale } = useI18n()
  const [hover, setHover] = useState<string | null>(null)
  const projection = useMemo(project, [])

  const placed = useMemo(
    () =>
      companies
        .map((entry) => ({ entry, point: resolveCity(entry.city) as CityPoint | null }))
        .filter((row): row is { entry: MapCompany; point: CityPoint } => row.point !== null),
    [companies]
  )
  const unplaced = companies.filter((entry) => !resolveCity(entry.city))

  const outline = useMemo(
    () => EGYPT_RING.map(([lon, lat], index) => `${index ? 'L' : 'M'}${projection.x(lon).toFixed(1)} ${projection.y(lat).toFixed(1)}`).join(' ') + ' Z',
    [projection]
  )

  const gridLines = useMemo(() => {
    const lines: { x1: number; y1: number; x2: number; y2: number; label: string; lx: number; ly: number }[] = []
    for (let lon = Math.ceil(projection.lon0 / 2) * 2; lon <= projection.lon1; lon += 2) {
      lines.push({
        x1: projection.x(lon), y1: projection.y(projection.lat1),
        x2: projection.x(lon), y2: projection.y(projection.lat0),
        label: `${lon}°`, lx: projection.x(lon), ly: HEIGHT - PAD / 2
      })
    }
    for (let lat = Math.ceil(projection.lat0 / 2) * 2; lat <= projection.lat1; lat += 2) {
      lines.push({
        x1: projection.x(projection.lon0), y1: projection.y(lat),
        x2: projection.x(projection.lon1), y2: projection.y(lat),
        label: `${lat}°`, lx: PAD / 2, ly: projection.y(lat)
      })
    }
    return lines
  }, [projection])

  const scaleBarKm = 200
  const kmPerDegreeLon = 111.32 * Math.cos((((projection.lat0 + projection.lat1) / 2) * Math.PI) / 180)
  const scaleBarWidth = (scaleBarKm / kmPerDegreeLon) * projection.scale

  return (
    <div className="rounded-3xl border border-line bg-white/[0.02] p-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[15px] font-extrabold text-ink">{locale === 'ar' ? 'خريطة الفرص' : 'Opportunity map'}</p>
          <p className="text-[11px] text-muted">
            {locale === 'ar'
              ? `${formatNumber(placed.length, locale)} شركة على الخريطة · ${formatNumber(unplaced.length, locale)} بدون مدينة معروفة`
              : `${placed.length} companies plotted · ${unplaced.length} with no known city`}
          </p>
        </div>
        <ul className="flex flex-wrap items-center gap-3 text-[10px] text-muted">
          {[
            { key: 'cyan', ar: '٨٥ وأعلى', en: '85+' },
            { key: 'violet', ar: '٧٠–٨٤', en: '70-84' },
            { key: 'amber', ar: '٥٥–٦٩', en: '55-69' },
            { key: 'red', ar: 'أقل من ٥٥', en: 'under 55' }
          ].map((band) => (
            <li key={band.key} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: BAND_COLOURS[band.key] }} />
              {locale === 'ar' ? band.ar : band.en}
            </li>
          ))}
        </ul>
      </div>

      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full" role="img" aria-label={locale === 'ar' ? 'خريطة شركات مصر' : 'Map of companies in Egypt'}>
        <defs>
          <linearGradient id="egy-fill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(139,92,246,0.18)" />
            <stop offset="100%" stopColor="rgba(34,211,238,0.10)" />
          </linearGradient>
        </defs>

        {gridLines.map((line, index) => (
          <g key={index}>
            <line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} stroke="currentColor" className="text-line" strokeWidth="0.5" strokeDasharray="2 4" opacity="0.55" />
            <text x={line.lx} y={line.ly} fontSize="8" className="fill-muted" textAnchor="middle">{line.label}</text>
          </g>
        ))}

        <path d={outline} fill="url(#egy-fill)" stroke="currentColor" className="text-violet" strokeWidth="1.6" strokeLinejoin="round" />

        {placed.map(({ entry, point }, index) => {
          const cx = projection.x(point.lon)
          const cy = projection.y(point.lat)
          const colour = BAND_COLOURS[scoreBand(entry.score)]
          const isActive = selected === entry.company
          const isHover = hover === entry.company
          const dim = selected !== null && !isActive
          return (
            <g
              key={entry.company}
              transform={`translate(${cx} ${cy})`}
              opacity={dim ? 0.22 : 1}
              style={{ transition: 'opacity 180ms ease', cursor: 'pointer' }}
              onMouseEnter={() => setHover(entry.company)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onSelect(isActive ? null : entry.company)}
              className="map-node"
              data-company={entry.company}
            >
              <circle r={isHover ? 15 : 11} fill={colour} opacity={0.16} style={{ transition: 'r 180ms ease' }} />
              <circle r={isHover ? 7.5 : 5.5} fill={colour} stroke="rgba(255,255,255,0.85)" strokeWidth="1.2" style={{ transition: 'r 180ms ease' }} />
              <text x={0} y={-18} fontSize="9.5" textAnchor="middle" className="fill-ink" opacity={isHover || isActive ? 1 : 0.75}>
                {locale === 'ar' ? point.ar : point.en}
              </text>
            </g>
          )
        })}

        {/* north arrow */}
        <g transform={`translate(${WIDTH - 40} 42)`} className="text-muted">
          <path d="M0 -14 L5 6 L0 2 L-5 6 Z" fill="currentColor" />
          <text x="0" y="20" fontSize="9" textAnchor="middle" className="fill-muted">N</text>
        </g>

        {/* scale bar */}
        <g transform={`translate(${PAD} ${HEIGHT - 26})`}>
          <line x1="0" y1="0" x2={scaleBarWidth} y2="0" stroke="currentColor" className="text-muted" strokeWidth="1.2" />
          <line x1="0" y1="-4" x2="0" y2="4" stroke="currentColor" className="text-muted" strokeWidth="1.2" />
          <line x1={scaleBarWidth} y1="-4" x2={scaleBarWidth} y2="4" stroke="currentColor" className="text-muted" strokeWidth="1.2" />
          <text x={scaleBarWidth / 2} y="-7" fontSize="9" textAnchor="middle" className="fill-muted">
            {locale === 'ar' ? `${formatNumber(scaleBarKm, locale)} كم` : `${scaleBarKm} km`}
          </text>
        </g>
      </svg>

      <p className="mt-1 text-[9px] text-muted/70">
        {locale === 'ar' ? 'حدود مصر من بيانات السواحل الحقيقية' : 'Egypt outline from real coastline data'} · {EGYPT_ATTRIBUTION}
      </p>

      {unplaced.length ? (
        <div className="mt-3 rounded-2xl border border-line bg-white/[0.02] p-3">
          <p className="text-[11px] font-bold text-muted">{locale === 'ar' ? 'مدينة غير معروفة' : 'Unknown city'}</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {unplaced.map((entry) => (
              <li key={entry.company}>
                <button
                  type="button"
                  onClick={() => onSelect(selected === entry.company ? null : entry.company)}
                  className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-muted hover:text-ink"
                >
                  {entry.company}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
