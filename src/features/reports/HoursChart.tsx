import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import type { ReportRow } from '@/utils/report'
import { formatDuration } from '@/utils/datetime'

type Datum = {
  name: string
  planned: number
  contract: number
  plannedMinutes: number
  contractMinutes: number
}

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload?: Datum }>
}) {
  const item = payload?.[0]?.payload
  if (!active || !item) return null
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-popover-foreground">{item.name}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
        <span className="size-2 rounded-[2px] bg-chart-1" aria-hidden />
        Planejadas:{' '}
        <span className="text-popover-foreground tabular-nums">
          {formatDuration(item.plannedMinutes)}
        </span>
      </p>
      <p className="flex items-center gap-1.5 text-muted-foreground">
        <span className="size-2 rounded-[2px] bg-chart-2" aria-hidden />
        Contrato:{' '}
        <span className="text-popover-foreground tabular-nums">
          {formatDuration(item.contractMinutes)}
        </span>
      </p>
    </div>
  )
}

/** Horas planejadas × contratadas por funcionário (mesma unidade, um eixo). */
export function HoursChart({ rows }: { rows: ReportRow[] }) {
  const data: Datum[] = rows.map((row) => ({
    name: row.name,
    planned: Math.round((row.netMinutes / 60) * 10) / 10,
    contract: Math.round((row.contractMinutes / 60) * 10) / 10,
    plannedMinutes: row.netMinutes,
    contractMinutes: row.contractMinutes,
  }))
  const height = Math.max(160, data.length * 44 + 60)

  return (
    <figure className="w-full">
      <ul
        className="mb-2 flex flex-wrap justify-center gap-4 text-xs text-muted-foreground"
        aria-label="Legenda"
      >
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-chart-1" aria-hidden />
          Horas planejadas
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-chart-2" aria-hidden />
          Contrato no período
        </li>
      </ul>
      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
            barGap={2}
          >
            <CartesianGrid horizontal={false} stroke="var(--border)" strokeOpacity={0.6} />
            <XAxis
              type="number"
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
              tickFormatter={(value: number) => `${value}h`}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={140}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: 'var(--accent)', opacity: 0.5 }}
              content={<ChartTooltip />}
              isAnimationActive={false}
            />
            <Bar
              dataKey="planned"
              name="Horas planejadas"
              fill="var(--chart-1)"
              radius={[0, 4, 4, 0]}
              maxBarSize={14}
            />
            <Bar
              dataKey="contract"
              name="Contrato no período"
              fill="var(--chart-2)"
              radius={[0, 4, 4, 0]}
              maxBarSize={14}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Horas planejadas e contratadas por funcionário</caption>
        <thead>
          <tr>
            <th scope="col">Funcionário</th>
            <th scope="col">Planejadas</th>
            <th scope="col">Contrato</th>
          </tr>
        </thead>
        <tbody>
          {data.map((item) => (
            <tr key={item.name}>
              <td>{item.name}</td>
              <td>{formatDuration(item.plannedMinutes)}</td>
              <td>{formatDuration(item.contractMinutes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
