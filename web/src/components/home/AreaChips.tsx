'use client';
// 2단 계층 상권 칩 (1행 도시 → 2행 동네) — REQ-04 AC-1. S-01·S-09 공용.
import { AREA_CITY, AREA_LABELS, AREA_SHORT_LABELS, VISIBLE_AREA_CITIES, VISIBLE_MVP_AREAS } from '@/domain/constants';
import type { MvpArea } from '@/types/api';

export function AreaChips({
  value,
  onChange,
  allowedAreas,
}: {
  value: MvpArea;
  onChange: (a: MvpArea) => void;
  onDark?: boolean;
  allowedAreas?: readonly MvpArea[];
}) {
  const pool = allowedAreas
    ? VISIBLE_MVP_AREAS.filter((a) => allowedAreas.includes(a))
    : VISIBLE_MVP_AREAS;
  const cities = allowedAreas
    ? VISIBLE_AREA_CITIES.filter((c) => pool.some((a) => AREA_CITY[a] === c))
    : VISIBLE_AREA_CITIES;
  if (pool.length === 0) return null;
  const activeCity = (cities as readonly string[]).includes(AREA_CITY[value])
    ? AREA_CITY[value]
    : cities[0];
  const areasInCity = pool.filter((a) => AREA_CITY[a] === activeCity);

  return (
    <div className="flex flex-col gap-[var(--spacing-02)]">
      <div role="group" aria-label="도시" className="flex flex-wrap gap-1.5">
        {cities.map((city) => {
          const on = city === activeCity;
          const tone = on
            ? 'border-brand bg-brand-soft font-bold text-brand'
            : 'border-line bg-transparent text-ink-muted hover:border-brand/50 hover:text-ink';
          return (
            <button
              key={city}
              type="button"
              aria-pressed={on}
              onClick={() => {
                if (city === activeCity) return;
                const first = pool.find((a) => AREA_CITY[a] === city);
                if (first) onChange(first);
              }}
              className={`min-h-8 cursor-pointer whitespace-nowrap rounded-lg border px-3 text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${tone}`}
            >
              {city}
            </button>
          );
        })}
      </div>
      <div role="group" aria-label="상권" className="flex flex-wrap gap-2">
        {areasInCity.map((a) => {
          const on = a === value;
          const tone = on
            ? 'border-brand bg-brand font-bold text-brand-ink'
            : 'border-line bg-surface-2/70 text-ink-muted hover:border-brand/50 hover:text-ink';
          return (
            <button
              key={a}
              type="button"
              aria-label={AREA_LABELS[a]}
              aria-pressed={on}
              onClick={() => onChange(a)}
              className={`min-h-9 cursor-pointer whitespace-nowrap rounded-full border px-3.5 text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${tone}`}
            >
              {AREA_SHORT_LABELS[a]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
