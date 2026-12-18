import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { kyivHourNow } from '@/lib/daily-digest';

type Cron = { path: string; schedule: string };

const crons: Cron[] = JSON.parse(readFileSync('vercel.json', 'utf8')).crons;

const jobs = [
  { path: '/api/cron/daily-digest', kyivHour: '09' },
  { path: '/api/cron/subscriber-reminders', kyivHour: '10' },
];

function parse(schedule: string) {
  const [minute, hour, dayOfMonth, month, dayOfWeek] = schedule.split(' ');
  expect([minute, dayOfMonth, month], `unsupported schedule "${schedule}"`).toEqual(['0', '*', '*']);
  return { hour: Number(hour), dayOfWeek: dayOfWeek === '*' ? null : Number(dayOfWeek) };
}

function daysOf(year: number): Date[] {
  const days: Date[] = [];
  for (let d = new Date(Date.UTC(year, 0, 1)); d.getUTCFullYear() === year; d = new Date(d.getTime() + 86_400_000)) days.push(d);
  return days;
}

test.describe('Vercel cron schedule vs Kyiv time', { tag: '@unit' }, () => {
  for (const job of jobs) {
    test(`${job.path} passes the ${job.kyivHour}:00 Kyiv check exactly once on each run day, all year`, () => {
      const schedules = crons.filter((c) => c.path === job.path).map((c) => parse(c.schedule));
      expect(schedules.length).toBeGreaterThan(0);

      const problems: string[] = [];
      for (const year of [2026, 2027]) {
        for (const day of daysOf(year)) {
          const runs = schedules.filter((s) => s.dayOfWeek === null || s.dayOfWeek === day.getUTCDay());
          if (runs.length === 0) continue;

          for (const minute of [0, 30, 59]) {
            const passing = runs.filter((s) => {
              const at = new Date(Date.UTC(year, day.getUTCMonth(), day.getUTCDate(), s.hour, minute));
              return kyivHourNow(at) === job.kyivHour;
            });
            if (passing.length !== 1) problems.push(`${day.toISOString().slice(0, 10)} :${minute} → ${passing.length} runs`);
          }
        }
      }

      expect(problems).toEqual([]);
    });
  }
});
