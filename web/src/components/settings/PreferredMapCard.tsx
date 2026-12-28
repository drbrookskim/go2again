'use client';
// Settings(/me) — 자주 사용하는 지도 앱 설정.
// 선택 값은 브라우저 localStorage에 저장되며 장소 상세(S-04)에서 선택 외 지도 앱은 disabled 처리된다.
import { useToast } from '@/components/feedback/ToastProvider';
import { SketchMapGoogle, SketchMapKakao, SketchMapNaver, SketchPin } from '@/components/ui/SketchIcons';

const MAP_ICONS = {
  naver: SketchMapNaver,
  kakao: SketchMapKakao,
  google: SketchMapGoogle,
} as const;
import { EXTERNAL_MAP_LABELS, EXTERNAL_MAP_TARGETS } from '@/lib/deeplink';
import { usePreferredMap } from '@/lib/preferred-map';
import type { ExternalMapTarget } from '@/types/api';

const OPTIONS: ReadonlyArray<{ value: ExternalMapTarget | null; label: string; desc: string }> = [
  ...EXTERNAL_MAP_TARGETS.map((t) => ({
    value: t,
    label: EXTERNAL_MAP_LABELS[t],
    desc: `길찾기를 ${EXTERNAL_MAP_LABELS[t]}로 열고, 상세에서는 이 앱만 활성화돼요`,
  })),
  {
    value: null,
    label: '설정 안 함 (모두 사용)',
    desc: '장소 상세에서 3개 지도 앱을 모두 눌러 볼 수 있어요 (길찾기는 네이버 지도)',
  },
];

export function PreferredMapCard() {
  const [preferred, setPreferred] = usePreferredMap();
  const { showToast } = useToast();

  function select(next: ExternalMapTarget | null) {
    setPreferred(next);
    showToast(
      next
        ? `자주 사용하는 지도 앱을 ${EXTERNAL_MAP_LABELS[next]}로 설정했어요`
        : '지도 앱 설정을 해제했어요',
    );
  }

  return (
    <fieldset className="soft-card rounded-[var(--radius-panel)] p-[var(--spacing-05)]">
      <div className="flex items-center gap-[var(--spacing-04)]">
        <span className="flex h-[var(--spacing-08)] w-[var(--spacing-08)] shrink-0 items-center justify-center rounded-[var(--radius-nested)] bg-brand-soft text-brand">
          <SketchPin size={20} />
        </span>
        <div className="min-w-0">
          <legend className="text-sm font-bold leading-[1.3] text-ink">자주 사용하는 지도 앱</legend>
          <p className="mt-[var(--spacing-01)] text-[12px] font-medium leading-[1.35] text-ink-muted">
            {preferred
              ? `현재 선택: ${EXTERNAL_MAP_LABELS[preferred]} (상세에서 다른 지도 앱은 비활성화)`
              : '장소 상세와 길찾기 버튼에 쓸 기본 지도 앱을 골라 보세요.'}
          </p>
        </div>
      </div>

      <div className="mt-[var(--spacing-05)] flex flex-col gap-[var(--spacing-03)]">
        {OPTIONS.map((o) => {
          const selected = preferred === o.value;
          const id = o.value ?? 'none';
          const Icon = o.value ? MAP_ICONS[o.value] : SketchPin;
          return (
            <label
              key={id}
              className={`flex min-h-[var(--spacing-10)] cursor-pointer items-start gap-[var(--spacing-04)] rounded-[var(--radius-control)] border px-[var(--spacing-04)] py-[var(--spacing-04)] transition focus-within:outline focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-brand ${
                selected
                  ? 'border-brand/60 bg-brand-soft text-ink'
                  : 'border-line bg-surface-2/50 hover:border-brand/40 hover:bg-surface-2'
              }`}
            >
              <input
                type="radio"
                name="preferred-map-app"
                value={id}
                checked={selected}
                onChange={() => select(o.value)}
                className="mt-[var(--spacing-01)] h-[var(--spacing-05)] w-[var(--spacing-05)] shrink-0 accent-[var(--brand)]"
              />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-[var(--spacing-02)] text-sm font-bold leading-[1.3] text-ink">
                  <Icon size={14} className={selected ? 'text-brand' : 'text-ink-muted'} />
                  <span>{o.label}</span>
                </span>
                <span className="mt-[var(--spacing-01)] text-[12px] font-medium leading-[1.35] text-ink-muted">{o.desc}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
