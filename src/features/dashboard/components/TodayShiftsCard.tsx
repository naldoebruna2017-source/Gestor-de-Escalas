import { CalendarDays, Moon } from 'lucide-react'
import { Link } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { EntryTypeBadge } from '@/features/dashboard/components/EntryTypeBadge'
import type { TodayShift } from '@/features/dashboard/dashboard-model'
import { formatDuration, formatShiftRange, isOvernight, netWorkMinutes } from '@/utils/datetime'

function ShiftTime({ shift }: { shift: TodayShift }) {
  if (shift.type !== 'work' || !shift.start || !shift.end) {
    return <span className="text-muted-foreground">—</span>
  }
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      {formatShiftRange(shift.start, shift.end)}
      {isOvernight(shift.start, shift.end) && (
        <Moon className="size-3.5 text-special" aria-label="Atravessa a meia-noite" />
      )}
    </span>
  )
}

function ShiftDuration({ shift }: { shift: TodayShift }) {
  if (shift.type !== 'work' || !shift.start || !shift.end)
    return <span className="text-muted-foreground">—</span>
  return (
    <span className="tabular-nums">
      {formatDuration(netWorkMinutes(shift.start, shift.end, shift.breakMinutes))}
    </span>
  )
}

export function TodayShiftsCard({ shifts, isDraft }: { shifts: TodayShift[]; isDraft: boolean }) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Escala de hoje</CardTitle>
        <CardDescription>Jornadas líquidas, descontado o intervalo.</CardDescription>
        <CardAction>
          {isDraft ? (
            <Badge variant="warning">Rascunho</Badge>
          ) : (
            shifts.length > 0 && <Badge variant="success">Publicada</Badge>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="px-0 sm:px-6">
        {shifts.length === 0 ? (
          <div className="px-6 sm:px-0">
            <EmptyState
              icon={CalendarDays}
              title="Nenhum lançamento para hoje"
              action={
                <Button asChild size="sm" variant="outline">
                  <Link to="/escalas">Abrir escalas</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden sm:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Funcionário</TableHead>
                    <TableHead>Cargo</TableHead>
                    <TableHead>Horário</TableHead>
                    <TableHead className="text-right">Jornada</TableHead>
                    <TableHead className="text-right">Situação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shifts.map((shift) => (
                    <TableRow key={shift.id}>
                      <TableCell className="font-medium">{shift.employee}</TableCell>
                      <TableCell className="text-muted-foreground">{shift.position}</TableCell>
                      <TableCell>
                        <ShiftTime shift={shift} />
                      </TableCell>
                      <TableCell className="text-right">
                        <ShiftDuration shift={shift} />
                      </TableCell>
                      <TableCell className="text-right">
                        <EntryTypeBadge type={shift.type} special={shift.special} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="divide-y sm:hidden">
              {shifts.map((shift) => (
                <li key={shift.id} className="flex items-center justify-between gap-3 px-6 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{shift.employee}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {shift.position} · <ShiftTime shift={shift} />
                    </p>
                  </div>
                  <EntryTypeBadge type={shift.type} special={shift.special} />
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
