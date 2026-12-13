export type ConcertStatus = 'attended' | 'going';
export type ConcertAttendance = {
  id: string;
  artist: string;
  city: string;
  venue: string;
  show_date: string;
  status: ConcertStatus;
};

export const CONCERT_ATTENDANCE_URL = '/api/concert-attendance';

export function concertAttendanceInput(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const { artist, venue, city, show_date, status } = raw as Record<string, unknown>;
  if (typeof artist !== 'string' || typeof venue !== 'string' || typeof city !== 'string') return null;
  const name = artist.trim();
  if (!name || [name, venue, city].some(value => value.length > 120)) return null;
  if (status !== 'attended' && status !== 'going') return null;
  if (typeof show_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(show_date) || show_date < '1900-01-01') return null;
  const date = new Date(show_date + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== show_date) return null;
  return { artist: name, venue: venue.trim(), city: city.trim(), show_date, status };
}
