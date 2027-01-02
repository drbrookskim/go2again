// Go2Again 전용 손그림 스케치 스타일 인라인 SVG 아이콘 모음.
// 모두 장식용(aria-hidden)으로 쓰며 currentColor를 따른다.
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function baseProps(size: number, className = '', rest: SVGProps<SVGSVGElement>) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    className: `shrink-0 ${className}`.trim(),
    ...rest,
  };
}

/** 홈: 둥근 오각형 집 윤곽 (home-01) */
export function SketchHome({ size = 18, className, ...rest }: IconProps) {
  return <SketchNavHome size={size} className={className} {...rest} />;
}

/** 기록: 책갈피가 꽂힌 단골 수첩 스케치 */
export function SketchLog({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M6.2 3.8h11.2c.8 0 1.4.6 1.4 1.4v14.2c0 .7-.6 1.3-1.3 1.3H6.4c-.9 0-1.6-.7-1.6-1.6V5.2c0-.8.6-1.4 1.4-1.4Z" />
      <path d="M8.5 4v16.5" />
      <path d="M11.4 8.7h4.8" />
      <path d="M11.4 12.4h4.2" />
      <path d="M11.4 16h2.6" />
    </svg>
  );
}

/** 친구: 그룹 아이콘 (user-group 통일) */
export function SketchFriends({ size = 18, className, ...rest }: IconProps) {
  return <SketchVisibilityFriends size={size} className={className} {...rest} />;
}

/** 사용자: 프로필 아이콘 (user 통일) */
export function SketchUser({ size = 18, className, ...rest }: IconProps) {
  return <SketchVisibilityPrivate size={size} className={className} {...rest} />;
}

/** 체크인 카메라 스케치 */
export function SketchCamera({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M4.2 8.2h2.7l1.4-2.3h7.4l1.4 2.3h2.7c.9 0 1.6.7 1.6 1.6v8.1c0 .9-.7 1.6-1.6 1.6H4.2c-.9 0-1.6-.7-1.6-1.6V9.8c0-.9.7-1.6 1.6-1.6Z" />
      <path d="M12 16.6a3.3 3.3 0 1 0-.1-6.6 3.3 3.3 0 0 0 .1 6.6Z" />
      <path d="M17.8 11.2h.2" />
    </svg>
  );
}

/** 장소 핀 스케치 */
export function SketchPin({ size = 16, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M12 20.6s6-5.3 6-10.3a6 6 0 1 0-12 0c0 5 6 10.3 6 10.3Z" />
      <path d="M12 12.2a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2Z" />
    </svg>
  );
}

/** 다시 감(재방문 루프) 스케치 */
export function SketchRepeat({ size = 16, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M17.2 4.6 20 7.3l-2.8 2.8" />
      <path d="M4.3 11.5V9.6c0-1.3 1-2.3 2.3-2.3h13" />
      <path d="M6.8 19.4 4 16.7l2.8-2.8" />
      <path d="M19.7 12.5v1.9c0 1.3-1 2.3-2.3 2.3h-13" />
    </svg>
  );
}

/** 링크/지도 공유 스케치 */
export function SketchShare({ size = 16, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M14.2 4.4h5.4v5.4" />
      <path d="M19.4 4.6 10.8 13.2" />
      <path d="M17.8 13.6v4.6c0 .8-.7 1.5-1.5 1.5H5.8c-.8 0-1.5-.7-1.5-1.5V7.7c0-.8.7-1.5 1.5-1.5h4.6" />
    </svg>
  );
}

/** 영수증 스케치 (톱니 밑단) */
export function SketchReceipt({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M6.2 3.8h11.6v16.4l-2-1.4-1.9 1.4-1.9-1.4-1.9 1.4-1.9-1.4-2 1.4V3.8Z" />
      <path d="M9.2 8.4h5.6" />
      <path d="M9.2 11.8h5.6" />
      <path d="M9.2 15.1h3.4" />
    </svg>
  );
}

/** 뒤로 화살표 스케치 */
export function SketchArrowLeft({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M14.8 5.4 8.2 12l6.6 6.6" />
    </svg>
  );
}

/** 앞으로 화살표 스케치 */
export function SketchArrowRight({ size = 16, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M5.2 12h13.4" />
      <path d="M13.2 6.6 18.8 12l-5.6 5.4" />
    </svg>
  );
}

/** 공개 범위 방패/자물쇠 스케치 */
export function SketchShield({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M12 3.6 5.2 6.4v5.4c0 4.4 2.9 7.8 6.8 8.9 3.9-1.1 6.8-4.5 6.8-8.9V6.4L12 3.6Z" />
      <path d="M9.6 12.1 11.3 13.8l3.5-3.6" />
    </svg>
  );
}

/** 로그아웃 아이콘 (logout-01 — 둥근 문 프레임 + 우측 화살표) */
export function SketchLogout({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M14.5 7.5V6.2c0-1.3-1-2.4-2.3-2.5L7 3.1C5.4 2.9 4 4.2 4 5.8v12.4c0 1.6 1.4 2.9 3 2.7l5.2-.6c1.3-.1 2.3-1.2 2.3-2.5v-1.3" />
      <path d="M10.5 12h9.5" />
      <path d="M17 8.5 20.5 12 17 15.5" />
    </svg>
  );
}

/** 정보 신고 깃발 스케치 */
export function SketchFlag({ size = 15, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M5.8 20.2V4.4" />
      <path d="M5.8 4.8h10.8l-2.1 3.7 2.1 3.7H5.8" />
    </svg>
  );
}

/** 네이버 지도 스케치 아이콘 (손그림 N 배지) */
export function SketchMapNaver({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M4.6 5.2c0-.7.6-1.2 1.3-1.2h12.2c.7 0 1.3.5 1.3 1.2v13.6c0 .7-.6 1.2-1.3 1.2H5.9c-.7 0-1.3-.5-1.3-1.2V5.2Z" />
      <path d="M8.7 16V8l6.6 8V8" />
    </svg>
  );
}

/** 카카오맵 스케치 아이콘 (손그림 말풍선 핀 + 점) */
export function SketchMapKakao({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M12 4.2c-4.4 0-7.8 2.8-7.8 6.4 0 2.3 1.4 4.3 3.6 5.4l-.8 3.6 3.7-2.4c.4.1.9.1 1.3.1 4.4 0 7.8-2.9 7.8-6.7S16.4 4.2 12 4.2Z" />
      <path d="M9.6 8.6v4M13.6 8.6l-2.7 2 2.9 2.1" />
    </svg>
  );
}

/** 구글 지도 스케치 아이콘 (손그림 지도 핀 + G) */
export function SketchMapGoogle({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M12 20.4s5.6-5 5.6-9.6a5.6 5.6 0 1 0-11.2 0c0 4.6 5.6 9.6 5.6 9.6Z" />
      <path d="M14.2 10.6h-2.2M14.2 10.6a2.4 2.4 0 1 1-.7-1.9" />
    </svg>
  );
}

/** 로그인 아이콘 (원형 프레임 + 인물 실루엣) */
export function SketchLogin({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="9.8" r="3.1" />
      <path d="M6.2 19.5a5.8 5.6 0 0 1 11.6 0" />
    </svg>
  );
}

/** 북마크 아이콘 (bookmark-01 통일) */
export function SketchBookmark({ size = 20, className, ...rest }: IconProps) {
  return <SketchNavBookmark size={size} className={className} {...rest} />;
}

/** 하단 내비바 1: 홈 (home-01 — 둥근 오각형 집 윤곽) */
export function SketchNavHome({ size = 20, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M4 11.2c0-1.15.52-2.24 1.42-2.96l4.74-3.8c1.08-.86 2.6-.86 3.68 0l4.74 3.8c.9.72 1.42 1.81 1.42 2.96v5.3c0 2.21-1.79 4-4 4H8c-2.21 0-4-1.79-4-4v-5.3Z" />
    </svg>
  );
}

/** 하단 내비바 2: MY (favourite — 둥근 하트) */
export function SketchNavHeart({ size = 20, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M19.46 5.05c-1.76-1.35-4.26-1.15-5.88.45L12 7.06 10.42 5.5c-1.62-1.6-4.12-1.8-5.88-.45-2.16 1.66-2.55 4.82-.85 7.04 1.47 1.92 4.1 4.44 7.06 6.95.72.61 1.78.61 2.5 0 2.96-2.51 5.59-5.03 7.06-6.95 1.7-2.22 1.31-5.38-.85-7.04Z" />
    </svg>
  );
}

/** 하단 내비바 3: 북마크 (bookmark-01 — 둥근 리본 북마크) */
export function SketchNavBookmark({ size = 20, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M5.75 5.75c0-1.52 1.23-2.75 2.75-2.75h7c1.52 0 2.75 1.23 2.75 2.75v14.55c0 .72-.8 1.15-1.4.74l-4.17-2.85a1.2 1.2 0 0 0-1.36 0l-4.17 2.85c-.6.41-1.4-.02-1.4-.74V5.75Z" />
    </svg>
  );
}

/** 하단 내비바 4: 친구 (share-08 — 3노드 연결 그래프) */
export function SketchNavShare({ size = 20, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <circle cx="6" cy="12" r="2.75" />
      <circle cx="17.5" cy="6.25" r="2.75" />
      <circle cx="17.5" cy="17.75" r="2.75" />
      <path d="M8.5 10.75 15 7.5" />
      <path d="M8.5 13.25 15 16.5" />
    </svg>
  );
}

/** 하단 내비바 5: 설정 (settings-01 — 6톱니 기어) */
export function SketchNavSettings({ size = 20, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 .92-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51.92H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

/** 공유 범위 1: 나만 보기 (user) */
export function SketchVisibilityPrivate({ size = 15, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5.5 20c.6-3.7 3.1-5.8 6.5-5.8s5.9 2.1 6.5 5.8" />
    </svg>
  );
}

/** 공유 범위 2: 친구 공개 (user-group) */
export function SketchVisibilityFriends({ size = 15, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <circle cx="12" cy="9.2" r="2.9" />
      <path d="M7.2 19.6c.4-3.1 2.2-4.8 4.8-4.8s4.4 1.7 4.8 4.8" />
      <path d="M7.6 5.2a2.5 2.5 0 0 0-2 3.8" />
      <path d="M4 17.2c.3-2 1.4-3.3 3-3.8" />
      <path d="M16.4 5.2a2.5 2.5 0 0 1 2 3.8" />
      <path d="M20 17.2c-.3-2-1.4-3.3-3-3.8" />
    </svg>
  );
}

/** 공유 범위 3: 전체공개 (view) */
export function SketchVisibilityPublic({ size = 15, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M2.5 12s3.7-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.7 6.5-9.5 6.5S2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </svg>
  );
}

/** 카드(그리드) 보기 아이콘 (grid-view) */
export function SketchGridView({ size = 15, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}

/** 리스트 보기 아이콘 (list-view — 3단 둥근 바) */
export function SketchListView({ size = 15, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <rect x="3.5" y="4" width="17" height="3.6" rx="1.4" />
      <rect x="3.5" y="10.2" width="17" height="3.6" rx="1.4" />
      <rect x="3.5" y="16.4" width="17" height="3.6" rx="1.4" />
    </svg>
  );
}

/** 삭제 아이콘 (delete-02 — 뚜껑 손잡이 + 2줄 휴지통) */
export function SketchDelete({ size = 16, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M4.5 6.8h15" />
      <path d="M9.2 6.8V5.2c0-.9.7-1.6 1.6-1.6h2.4c.9 0 1.6.7 1.6 1.6v1.6" />
      <path d="M6.4 6.8l.9 11.4c.1 1.2 1.1 2.2 2.4 2.2h4.6c1.3 0 2.3-1 2.4-2.2l.9-11.4" />
      <path d="M10.2 11.2v5" />
      <path d="M13.8 11.2v5" />
    </svg>
  );
}

/** 공유 범위별 공통 아이콘 맵 (private=user · friends=user-group · link=view) */
export const VISIBILITY_ICONS = {
  private: SketchVisibilityPrivate,
  friends: SketchVisibilityFriends,
  link: SketchVisibilityPublic,
} as const;

/** 편집 아이콘 (edit-02 — 연필 + 밑줄) */
export function SketchEdit({ size = 16, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M14.2 5.2 18.8 9.8" />
      <path d="M4.5 19.5h3.3c.5 0 1-.2 1.4-.6l9.6-9.6c1-1 1-2.6 0-3.6l-.5-.5c-1-1-2.6-1-3.6 0l-9.6 9.6c-.4.4-.6.9-.6 1.4v3.3Z" />
      <path d="M13.5 19.5h6" />
    </svg>
  );
}

/** 알림 아이콘 (notification-01 — 둥근 종 + 하단 추) */
export function SketchNotification({ size = 18, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M18.2 14.2V10a6.2 6.2 0 1 0-12.4 0v4.2c0 .9-.4 1.7-1.1 2.2-.8.6-.4 1.9.6 1.9h13.4c1 0 1.4-1.3.6-1.9-.7-.5-1.1-1.3-1.1-2.2Z" />
      <path d="M9.4 18.3a2.6 2.6 0 0 0 5.2 0" />
    </svg>
  );
}

/** 체크 아이콘 (tick-02 — 깔끔한 체크 마크) */
export function SketchTick({ size = 14, className, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, className, rest)}>
      <path d="M5 12.8 9.5 17.3 19 7.2" strokeWidth={2.2} />
    </svg>
  );
}
