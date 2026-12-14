export const cronAuth = { authorization: `Bearer ${process.env.CRON_SECRET ?? ''}` };

export function kyivHour(date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', hour12: false }).format(date);
}
