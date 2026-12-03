import { timingSafeEqual } from 'crypto';

export function isCronAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const header = request.headers.get('authorization');
  if (!cronSecret || !header) return false;

  const expected = Buffer.from(`Bearer ${cronSecret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
