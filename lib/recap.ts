import { differenceInCalendarDays } from 'date-fns';
import type { Book } from '@/db/database';

export type YearRecap = {
  year: number;
  finished: number;
  reportCount: number;
  rereadCount: number;
  avgRating: number | null;
  avgDays: number | null;
  monthly: number[]; // 1월~12월 완독 권수
  bestMonth: { month: number; count: number } | null;
  topGenre: { name: string; count: number } | null;
  genres: { name: string; count: number }[];
  topBooks: Book[]; // 평점 높은 순 최대 3권
  books: Book[]; // 그 해 완독한 책, 완독일 순
};

// 완독 기록이 있는 연도 목록 (최신순). 기록이 없어도 올해는 항상 포함한다.
export function recapYears(books: Book[], currentYear: number): number[] {
  const years = new Set<number>([currentYear]);
  for (const b of books) {
    const y = Number(b.finish_date?.slice(0, 4));
    if (Number.isInteger(y) && y > 0) years.add(y);
  }
  return [...years].sort((a, b) => b - a);
}

// 한 해의 결산. 그 해에 완독한 책만 센다 (목표 집계와 같은 기준).
export function computeYearRecap(books: Book[], year: number): YearRecap {
  const prefix = `${year}-`;
  const done = books
    .filter((b) => b.is_stopped !== 1 && !!b.finish_date?.startsWith(prefix))
    .sort((a, b) => (a.finish_date! < b.finish_date! ? -1 : 1));

  const monthly = Array.from({ length: 12 }, () => 0);
  for (const b of done) {
    const m = Number(b.finish_date!.slice(5, 7));
    if (m >= 1 && m <= 12) monthly[m - 1]++;
  }
  const maxCount = Math.max(0, ...monthly);
  const bestMonth =
    maxCount > 0
      ? { month: monthly.indexOf(maxCount) + 1, count: maxCount }
      : null;

  const rated = done.filter((b) => !!b.rating);
  const avgRating = rated.length
    ? rated.reduce((a, b) => a + (b.rating ?? 0), 0) / rated.length
    : null;

  const periods = done
    .filter((b) => !!b.start_date)
    .map(
      (b) =>
        differenceInCalendarDays(
          new Date(b.finish_date!),
          new Date(b.start_date!)
        ) + 1
    )
    .filter((d) => d > 0);
  const avgDays = periods.length
    ? Math.round(periods.reduce((a, b) => a + b, 0) / periods.length)
    : null;

  const genreMap = new Map<string, number>();
  for (const b of done) {
    const g = b.genre ?? '미분류';
    genreMap.set(g, (genreMap.get(g) ?? 0) + 1);
  }
  const genres = [...genreMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const topBooks = [...rated]
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 3);

  return {
    year,
    finished: done.length,
    reportCount: done.filter((b) => b.has_report === 1).length,
    rereadCount: done.filter((b) => b.read_count > 1).length,
    avgRating,
    avgDays,
    monthly,
    bestMonth,
    topGenre: genres[0] ?? null,
    genres,
    topBooks,
    books: done,
  };
}
