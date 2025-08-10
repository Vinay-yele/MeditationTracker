"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { CalendarDays, Clock, Flame, Pause, Play, RotateCcw, TimerReset, Video, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

import { getMonthData, getStats, saveSession } from "./actions"

type Stats = {
  configured: boolean
  totalMinutes: number
  totalSessions: number
  currentStreak: number
  longestStreak: number
  todayMinutes: number
}

type MonthData = {
  configured: boolean
  year: number
  month: number // 1-12
  days: { day: number; minutes: number }[]
}

function formatHM(totalSeconds: number) {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  if (h > 0) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

function getClientToday() {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  return `${yyyy}-${mm}-${dd}`
}

function getMonthLabel(year: number, month: number) {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  })
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate()
}

function firstWeekday(year: number, month: number) {
  // 0 = Sunday ... 6 = Saturday
  return new Date(year, month - 1, 1).getDay()
}

export default function Page() {
  const { toast } = useToast()
  const [isPending, startTransition] = useTransition()

  // Stats
  const [stats, setStats] = useState<Stats>({
    configured: true,
    totalMinutes: 0,
    totalSessions: 0,
    currentStreak: 0,
    longestStreak: 0,
    todayMinutes: 0,
  })

  // Calendar state
  const now = new Date()
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth() + 1) // 1-12
  const [monthData, setMonthData] = useState<MonthData>({
    configured: true,
    year: viewYear,
    month: viewMonth,
    days: [],
  })

  // Meditation dialog/timer
  const [open, setOpen] = useState(false)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0) // seconds
  const [note, setNote] = useState("")

  // Load initial data
  useEffect(() => {
    const clientToday = getClientToday()
    startTransition(async () => {
      const s = await getStats(clientToday)
      setStats(s)
    })
  }, [])

  useEffect(() => {
    startTransition(async () => {
      const md = await getMonthData(viewYear, viewMonth)
      setMonthData(md)
    })
  }, [viewYear, viewMonth])

  // Timer
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setElapsed((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [running])

  const closeDialogReset = () => {
    setOpen(false)
    setRunning(false)
    setElapsed(0)
    setNote("")
  }

  const handleSave = async () => {
    const clientToday = getClientToday()
    const res = await saveSession({
      date: clientToday,
      durationSec: elapsed,
      note: note.trim() || undefined,
    })
    if (!res.configured) {
      toast({
        title: "Database not configured",
        description: "Set MONGODB_URI and MONGODB_DB in your deployment to save sessions. Your session was not saved.",
        variant: "destructive",
      })
      return
    }
    if (!res.ok) {
      toast({
        title: "Failed to save",
        description: res.error || "Please try again later.",
        variant: "destructive",
      })
      return
    }
    toast({ title: "Session saved", description: `Logged ${Math.round(elapsed / 60)} minutes.` })
    // Refresh stats and calendar
    const [s, md] = await Promise.all([getStats(clientToday), getMonthData(viewYear, viewMonth)])
    setStats(s)
    setMonthData(md)
    closeDialogReset()
  }

  const handleStartMeditation = () => {
    setOpen(true)
    setRunning(false)
    setElapsed(0)
  }

  const grid = useMemo(() => {
    const dim = daysInMonth(viewYear, viewMonth)
    const start = firstWeekday(viewYear, viewMonth)
    const cells: { day?: number; minutes?: number }[] = []
    for (let i = 0; i < start; i++) cells.push({})
    const dayMinutes = new Map<number, number>()
    monthData.days.forEach((d) => dayMinutes.set(d.day, d.minutes))
    for (let d = 1; d <= dim; d++) {
      cells.push({ day: d, minutes: dayMinutes.get(d) || 0 })
    }
    // Fill to 6 weeks (42 cells) for consistent height
    while (cells.length < 42) cells.push({})
    return cells
  }, [viewYear, viewMonth, monthData.days])

  const todayStr = getClientToday()
  const isToday = (d?: number) => {
    if (!d) return false
    const mm = String(viewMonth).padStart(2, "0")
    const dd = String(d).padStart(2, "0")
    const ds = `${viewYear}-${mm}-${dd}`
    return ds === todayStr
  }

  const configured = stats.configured && monthData.configured

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#ececec] to-[#fafafa] dark:from-[#0C0C0C] dark:to-[#0A0A0A]">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
              <Video className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Meditation Tracker</h1>
              <p className="text-sm text-muted-foreground">Cultivate calm, one minute at a time.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={handleStartMeditation} className="gap-2 bg-emerald-600 hover:bg-emerald-700">
              <Play className="h-4 w-4" />
              Start Meditation
            </Button>
          </div>
        </header>

        {!configured && (
          <Card className="mt-6 border-amber-300 bg-amber-50 dark:bg-amber-950/30">
            <CardHeader>
              <CardTitle className="text-amber-800 dark:text-amber-200">Database not configured</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-amber-900/90 dark:text-amber-200/90 space-y-2">
              <p>
                To enable saving sessions, set the environment variables {"'MONGODB_URI'"} and {"'MONGODB_DB'"} in your
                Vercel project settings and redeploy.
              </p>
              <ul className="list-disc pl-6">
                <li>{"MONGODB_URI"}: your MongoDB connection string</li>
                <li>
                  {"MONGODB_DB"}: database name (e.g., {"'meditation'"} )
                </li>
              </ul>
              <p className="text-muted-foreground">The UI will work, but data won&apos;t persist until configured.</p>
            </CardContent>
          </Card>
        )}

        <section className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Minutes</CardTitle>
            </CardHeader>
            <CardContent className="flex items-end justify-between">
              <div className="text-3xl font-semibold tabular-nums">{stats.totalMinutes}</div>
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Clock className="h-4 w-4" /> min
              </span>
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Current Streak</CardTitle>
            </CardHeader>
            <CardContent className="flex items-end justify-between">
              <div className="text-3xl font-semibold tabular-nums">{stats.currentStreak}</div>
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Flame className="h-4 w-4" /> days
              </span>
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Longest Streak</CardTitle>
            </CardHeader>
            <CardContent className="flex items-end justify-between">
              <div className="text-3xl font-semibold tabular-nums">{stats.longestStreak}</div>
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Flame className="h-4 w-4" /> days
              </span>
            </CardContent>
          </Card>
        </section>

        <section className="mt-6 grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-6">
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-5 w-5 text-emerald-600" />
                Calendar
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const d = new Date(viewYear, viewMonth - 2, 1)
                    setViewYear(d.getFullYear())
                    setViewMonth(d.getMonth() + 1)
                  }}
                >
                  {"‹"}
                </Button>
                <div className="min-w-[10ch] text-center font-medium">{getMonthLabel(viewYear, viewMonth)}</div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const d = new Date(viewYear, viewMonth, 1)
                    setViewYear(d.getFullYear())
                    setViewMonth(d.getMonth() + 1)
                  }}
                >
                  {"›"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const now = new Date()
                    setViewYear(now.getFullYear())
                    setViewMonth(now.getMonth() + 1)
                  }}
                >
                  Today
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 text-xs text-muted-foreground mb-2">
                <div className="py-1 text-center">Sun</div>
                <div className="py-1 text-center">Mon</div>
                <div className="py-1 text-center">Tue</div>
                <div className="py-1 text-center">Wed</div>
                <div className="py-1 text-center">Thu</div>
                <div className="py-1 text-center">Fri</div>
                <div className="py-1 text-center">Sat</div>
              </div>
              <div className="grid grid-cols-7 gap-2 sm:gap-3">
                {grid.map((cell, idx) => {
                  const active = !!cell.day
                  const minutes = cell.minutes || 0
                  const hasMeditation = active && minutes > 0
                  return (
                    <div
                      key={idx}
                      className={cn(
                        "aspect-square rounded-lg border text-sm p-1 sm:p-2 flex flex-col",
                        active ? "opacity-100" : "opacity-40",
                        hasMeditation
                          ? "border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-900/20"
                          : "border-transparent bg-muted/40",
                      )}
                      aria-label={active ? `Day ${cell.day}${hasMeditation ? `, ${minutes} minutes` : ""}` : "Empty"}
                    >
                      <div className={cn("flex items-center justify-between")}>
                        <div
                          className={cn(
                            "h-6 w-6 text-center leading-6 rounded-full",
                            isToday(cell.day) ? "bg-emerald-600 text-white" : "text-muted-foreground",
                          )}
                        >
                          {cell.day ? cell.day : ""}
                        </div>
                        {hasMeditation && (
                          <Badge variant="secondary" className="ml-auto text-[10px] px-1 py-0 h-5">
                            {minutes}m
                          </Badge>
                        )}
                      </div>
                      <div className="mt-auto">
                        {/* Intensity bar */}
                        {active && (
                          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{
                                width: `${Math.min(100, Math.round((minutes / 60) * 100))}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-emerald-600" />
                Today
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-sm text-muted-foreground">Minutes meditated</div>
                <div className="text-2xl font-semibold tabular-nums">{stats.todayMinutes}</div>
              </div>
              <Separator />
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={handleStartMeditation} className="gap-2 bg-transparent">
                  <Play className="h-4 w-4" />
                  Quick start
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    // Quick 5 min session
                    setOpen(true)
                    setRunning(true)
                    setElapsed(5 * 60)
                  }}
                  className="gap-2"
                >
                  <TimerReset className="h-4 w-4" />5 min
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setOpen(true)
                    setRunning(true)
                    setElapsed(10 * 60)
                  }}
                  className="gap-2"
                >
                  <TimerReset className="h-4 w-4" />
                  10 min
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Hint: Use the Start Meditation button to open a calm full-screen view with a waterfall video.
              </p>
            </CardContent>
          </Card>
        </section>
      </div>

      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : closeDialogReset())}>
        <DialogContent className="max-w-[min(100vw,1100px)] p-0 overflow-hidden">
          <div className="relative">
            <video
              className="w-full h-[60vh] sm:h-[70vh] object-cover"
              src="https://cdn.coverr.co/videos/coverr-wachirathan-waterfall-8425/1080p.mp4"
              autoPlay
              muted
              loop
              playsInline
              aria-label="Peaceful waterfall video background"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="backdrop-blur-md bg-black/20 rounded-2xl px-6 py-5 sm:px-8 sm:py-6 text-white shadow-lg border border-white/10 w-[min(92%,680px)]">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm text-white/80">Meditation in progress</div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="icon"
                      className="rounded-full bg-white/20 hover:bg-white/30 border border-white/20"
                      onClick={() => setRunning((r) => !r)}
                    >
                      {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      <span className="sr-only">{running ? "Pause" : "Start"}</span>
                    </Button>
                    <DialogClose asChild>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="rounded-full bg-white/20 hover:bg-white/30 border border-white/20"
                        onClick={() => closeDialogReset()}
                      >
                        <X className="h-4 w-4" />
                        <span className="sr-only">Close</span>
                      </Button>
                    </DialogClose>
                  </div>
                </div>
                <div className="mt-2 sm:mt-3 text-center">
                  <div className="text-5xl sm:text-6xl font-semibold tabular-nums">{formatHM(elapsed)}</div>
                  <div className="mt-2 sm:mt-3 text-xs sm:text-sm text-white/80">
                    Tip: Pause if needed. When you are ready, save your session below.
                  </div>
                </div>
                <div className="mt-4 sm:mt-6 grid gap-3">
                  <Input
                    placeholder="Optional note (e.g., breathing, mantra, how you feel)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="bg-white/90 text-black placeholder:text-black/50"
                  />
                  <div className="flex flex-wrap items-center gap-2 justify-center">
                    <Button
                      className="bg-emerald-600 hover:bg-emerald-700"
                      onClick={handleSave}
                      disabled={elapsed < 30 || isPending}
                    >
                      Save session
                    </Button>
                    <Button variant="secondary" onClick={() => setElapsed(0)} className="gap-2">
                      <RotateCcw className="h-4 w-4" />
                      Reset timer
                    </Button>
                    <Button variant="ghost" className="text-white hover:bg-white/10" onClick={() => closeDialogReset()}>
                      Discard
                    </Button>
                  </div>
                  <div className="text-center text-xs text-white/80">
                    Minimum 30 seconds to save. Your data is stored in MongoDB when configured.
                  </div>
                </div>
              </div>
            </div>
          </div>
          <DialogHeader className="sr-only">
            <DialogTitle>Meditation</DialogTitle>
            <DialogDescription>Peaceful waterfall with timer</DialogDescription>
          </DialogHeader>
          <DialogFooter className="sr-only" />
        </DialogContent>
      </Dialog>
    </main>
  )
}
