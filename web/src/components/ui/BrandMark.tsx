// Go2Again 브랜드 마크: 2번 골드 원형 엠블럼(4방위 포인트 이중 링 + G2A 모노그램) 벡터 심볼 + 워드마크.
// 모든 인스턴스가 동일한 그라데이션 정의를 쓰므로 고정 id를 사용해 SSR/CSR(HMR 포함) useId 불일치를 방지한다.
const GRAD_GOLD_ID = 'g2a-gold-emblem';

export function G2AGoldEmblem({ className = 'h-8 w-8' }: { className?: string }) {
  const gradGold = GRAD_GOLD_ID;

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={gradGold} x1="16" y1="14" x2="104" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f3dfa8" />
          <stop offset="50%" stopColor="var(--brand)" />
          <stop offset="100%" stopColor="#9c6e24" />
        </linearGradient>
      </defs>

      {/* 외곽 4방위 포인트 원형 프레임 */}
      <path
        d="M60 7 L65.5 13.5 A47 47 0 0 1 106.5 54.5 L113 60 L106.5 65.5 A47 47 0 0 1 65.5 106.5 L60 113 L54.5 106.5 A47 47 0 0 1 13.5 65.5 L7 60 L13.5 54.5 A47 47 0 0 1 54.5 13.5 Z"
        stroke={`url(#${gradGold})`}
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      {/* 내부 얇은 원형 링 */}
      <circle
        cx="60"
        cy="60"
        r="41.5"
        stroke={`url(#${gradGold})`}
        strokeWidth="1.4"
        strokeOpacity="0.72"
      />

      {/* G 스크립트 모노그램 */}
      <path
        d="M46.5 41.5C43.2 34.5 32.5 34.8 27.5 43.2C22.8 51.2 24.4 62.6 31.6 64.4C37.6 65.9 43.2 60.2 46.8 51.8L37.4 81.2C34.4 90.2 25.4 93.8 21.4 90.2C18.6 87.6 21.2 81.4 29.2 76.2L44.2 66.8"
        stroke={`url(#${gradGold})`}
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* 2 스크립트 모노그램 */}
      <path
        d="M53.5 43.5C57.6 34.8 70.6 33.4 71.4 43.8C72.2 53.2 60.2 64.8 49.4 75.8C58.2 74.6 65.2 77.4 72.8 76.4"
        stroke={`url(#${gradGold})`}
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* A 스크립트 모노그램 */}
      <path
        d="M66.2 76.2L86.4 36.2L91.8 75.8C92.4 80.2 95.8 82.4 99.6 80.6"
        stroke={`url(#${gradGold})`}
        strokeWidth="5.0"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M71.5 60.8C79.4 58.6 87.8 58.6 95.2 60.2"
        stroke={`url(#${gradGold})`}
        strokeWidth="3.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <G2AGoldEmblem className={compact ? 'h-8 w-8' : 'h-9 w-9'} />
      <span className="inline-flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
        <span className="font-display text-xl font-bold tracking-tight text-ink">
          Go2Again
        </span>
        <span className="text-xs font-semibold tracking-[-0.01em] text-brand">
          고고맛집
        </span>
      </span>
      {compact ? null : (
        <span className="hidden border-l border-line pl-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-ink-muted sm:inline">
          Revisit log
        </span>
      )}
    </span>
  );
}
