"use server"

import { getDb } from "@/lib/mongodb"

// Types for responses
export type SaveSessionInput = {
  date: string // "YYYY-MM-DD" in user's local time
  durationSec: number
  note?: string
}

export async function saveSession(
  input: SaveSessionInput,
): Promise<{ ok: boolean; configured: boolean; error?: string }> {
  try {
    const db = await getDb()
    const sessions = db.collection("sessions")
    const doc = {
      date: input.date,
      durationSec: Math.max(0, Math.round(input.durationSec)),
      note: input.note,
      createdAt: new Date(),
    }
    if (doc.durationSec < 30) {
      return { ok: false, configured: true, error: "Minimum duration is 30 seconds." }
    }
    await sessions.insertOne(doc)
    return { ok: true, configured: true }
  } catch (e: any) {
    if (e?.name === "DBNotConfigured") {
      return { ok: false, configured: false, error: "Database not configured." }
    }
    return { ok: false, configured: true, error: e?.message || "Unknown error" }
  }
}

export type Stats = {
  configured: boolean
  totalMinutes: number
  totalSessions: number
  currentStreak: number
  longestStreak: number
  todayMinutes: number
}

// clientToday: user's local YYYY-MM-DD
export async function getStats(clientToday: string): Promise<Stats> {
  try {
    const db = await getDb()
    const sessions = db.collection("sessions")
    // Aggregate total minutes and sessions
    const agg = await sessions
      .aggregate<{ totalSec: number; count: number }>([
        { $group: { _id: null, totalSec: { $sum: "$durationSec" }, count: { $sum: 1 } } },
      ])
      .toArray()
    const totalSec = agg[0]?.totalSec || 0
    const totalSessions = agg[0]?.count || 0

    // Today minutes
    const todayAgg = await sessions
      .aggregate<{ totalSec: number }>([
        { $match: { date: clientToday } },
        { $group: { _id: null, totalSec: { $sum: "$durationSec" } } },
      ])
      .toArray()
    const todayMinutes = Math.round((todayAgg[0]?.totalSec || 0) / 60)

    // Unique dates set
    const dates = await sessions.distinct("date")
    dates.sort() // ascending "YYYY-MM-DD"
    const dateSet = new Set<string>(dates)

    // Current streak: count back from clientToday
    const currentStreak = (() => {
      let streak = 0
      const d = new Date(clientToday + "T00:00:00")
      while (true) {
        const yyyy = d.getFullYear()
        const mm = String(d.getMonth() + 1).padStart(2, "0")
        const dd = String(d.getDate()).padStart(2, "0")
        const key = `${yyyy}-${mm}-${dd}`
        if (dateSet.has(key)) {
          streak++
          d.setDate(d.getDate() - 1)
        } else {
          break
        }
      }
      return streak
    })()

    // Longest streak: scan all dates
    const longestStreak = (() => {
      let best = 0
      const set = dateSet
      for (const key of set) {
        // potential start of a sequence
        const d = new Date(key + "T00:00:00")
        const prev = new Date(d)
        prev.setDate(prev.getDate() - 1)
        const pkey = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}-${String(prev.getDate()).padStart(2, "0")}`
        if (!set.has(pkey)) {
          // count forward
          let count = 0
          const cur = new Date(d)
          while (true) {
            const ckey = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`
            if (set.has(ckey)) {
              count++
              cur.setDate(cur.getDate() + 1)
            } else {
              break
            }
          }
          if (count > best) best = count
        }
      }
      return best
    })()

    return {
      configured: true,
      totalMinutes: Math.round(totalSec / 60),
      totalSessions,
      currentStreak,
      longestStreak,
      todayMinutes,
    }
  } catch (e: any) {
    if (e?.name === "DBNotConfigured") {
      return {
        configured: false,
        totalMinutes: 0,
        totalSessions: 0,
        currentStreak: 0,
        longestStreak: 0,
        todayMinutes: 0,
      }
    }
    throw e
  }
}

export type MonthData = {
  configured: boolean
  year: number
  month: number // 1-12
  days: { day: number; minutes: number }[]
}

export async function getMonthData(year: number, month: number): Promise<MonthData> {
  try {
    const db = await getDb()
    const sessions = db.collection("sessions")
    const prefix = `${year}-${String(month).padStart(2, "0")}-`
    const docs = await sessions
      .find<{ date: string; durationSec: number }>({ date: { $regex: `^${prefix}` } })
      .project({ date: 1, durationSec: 1 })
      .toArray()
    const byDay = new Map<number, number>()
    for (const d of docs) {
      const day = Number(d.date.slice(8, 10))
      byDay.set(day, (byDay.get(day) || 0) + d.durationSec)
    }
    const days: { day: number; minutes: number }[] = []
    for (const [day, totalSec] of byDay.entries()) {
      days.push({ day, minutes: Math.round(totalSec / 60) })
    }
    days.sort((a, b) => a.day - b.day)
    return { configured: true, year, month, days }
  } catch (e: any) {
    if (e?.name === "DBNotConfigured") {
      return { configured: false, year, month, days: [] }
    }
    throw e
  }
}
