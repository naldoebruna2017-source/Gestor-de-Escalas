import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import type { DemoDailyHours } from '@/features/dashboard/demo-data'

type TooltipPayload = { payload?: DemoDailyHours }

function ChartTooltip({ active, payload }: { active?: boolean; payload?: TooltipPayload[] }) {
  const item = payload?.[0]?.payload
  if (!active || !item) return null
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-popover-foreground">{item.dayLong}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
        <span className="size-2 rounded-[2px] bg-chart-1" aria-hidden />
        <span className="text-popover-foreground tabular-nums">{item.hours}h</span> planejadas
      </p>
    </div>
  )
}

/** Horas planejadas por dia da semana (série única: sem legenda, o título a identifica). */
export function WeeklyHoursChart({ data }: { data: DemoDailyHours[] }) {
  return (
    <figure className="w-full">
      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
            barCategoryGap="28%"
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="0"
              strokeOpacity={0.6}
            />
            <XAxis
              dataKey="day"
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
              tickMargin={8}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
              tickFormatter={(value: number) => `${value}h`}
              width={48}
            />
            <Tooltip
              cursor={{ fill: 'var(--accent)', opacity: 0.5 }}
              content={<ChartTooltip />}
              isAnimationActive={false}
            />
            <Bar
              dataKey="hours"
              name="Horas planejadas"
              fill="var(--chart-1)"
              radius={[4, 4, 0, 0]}
              maxBarSize={44}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Alternativa acessível ao gráfico */}
      <table className="sr-only">
        <caption>Horas planejadas por dia da semana</caption>
        <thead>
          <tr>
            <th scope="col">Dia</th>
            <th scope="col">Horas</th>
          </tr>
        </thead>
        <tbody>
          {data.map((item) => (
            <tr key={item.day}>
              <td>{item.dayLong}</td>
              <td>{item.hours}h</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
