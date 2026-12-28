// '초기 기록자' 목록 — REQ-04 AC-7, EX-08, D-13. 동의한 시딩 사용자만, "이름 · 장소 N회 · 최근 MM.DD"(정오표 C-05).
// 저장 수·친구 수 없음. 행이 없으면 영역을 숨긴다. S-01 빈 화면·S-09 공용.
import { Avatar } from '@/components/ui/Avatar';
import { formatSeederLine } from '@/domain/format';
import type { SeederPlaceItem } from '@/types/api';
import { SEEDERS_TITLE } from './copy';

export function SeederList({ items, bare = false }: { items: SeederPlaceItem[]; bare?: boolean }) {
  if (items.length === 0) return null;
  return (
    <section
      aria-label={SEEDERS_TITLE}
      className={bare ? '' : 'border-t border-warm-border pt-2'}
    >
      <h2 className={bare ? 'pb-2 text-sm font-bold text-ink-muted' : 'px-4 pb-1 pt-2 text-sm font-bold text-ink-muted'}>
        {SEEDERS_TITLE}
      </h2>
      <ul className={bare ? 'divide-y divide-line' : undefined}>
        {items.map((s) => (
          <li
            key={`${s.user.userId}:${s.place.placeId}`}
            className={bare ? 'flex min-h-13 items-center gap-3 py-2' : 'flex min-h-12 items-center gap-3 px-4 py-1'}
          >
            <Avatar name={s.user.name} />
            <span className="text-sm text-ink">
              {formatSeederLine(s.user.name, s.place.name, s.visitCount, s.lastVisitedAt)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
