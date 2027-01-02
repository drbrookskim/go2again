'use client';
// 설정(/me) — 알림 설정 카드 (notification-01 아이콘 + 트리형 토글 옵션)
import { useEffect, useState } from 'react';
import { useToast } from '@/components/feedback/ToastProvider';
import { SketchNotification } from '@/components/ui/SketchIcons';

const STORAGE_KEY = 'go2again.notifications.v1';

type NotifPrefs = {
  enabled: boolean;
  friendRequest: boolean;
  friendSharedPlace: boolean;
  placeMemo: boolean;
};

const DEFAULT_PREFS: NotifPrefs = {
  enabled: false,
  friendRequest: true,
  friendSharedPlace: true,
  placeMemo: true,
};

const SUB_ITEMS: ReadonlyArray<{
  key: keyof Omit<NotifPrefs, 'enabled'>;
  label: string;
  desc: string;
}> = [
  { key: 'friendRequest', label: '친구 요청 · 수락', desc: '새 친구 요청이나 맞팔 연결 시 알려드려요' },
  { key: 'friendSharedPlace', label: '친구의 새 공유 맛집', desc: '맞팔 친구가 새 맛집을 공개하면 알려드려요' },
  { key: 'placeMemo', label: '내 맛집 한줄 메모', desc: '친구가 내 맛집에 한줄 메모를 남기면 알려드려요' },
];

function Switch({
  checked,
  disabled,
  label,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-45 ${
        checked ? 'border-brand bg-brand' : 'border-line bg-surface-2'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function NotificationSettingsCard() {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<NotifPrefs>(DEFAULT_PREFS);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<NotifPrefs>;
        setPrefs({ ...DEFAULT_PREFS, ...parsed });
      }
    } catch {
      // ignore storage errors
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(window.Notification.permission);
    } else {
      setPermission('unsupported');
    }
  }, []);

  function persist(next: NotifPrefs) {
    setPrefs(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  async function toggleMaster() {
    if (prefs.enabled) {
      persist({ ...prefs, enabled: false });
      showToast('알림을 껐어요');
      return;
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (window.Notification.permission === 'denied') {
        setPermission('denied');
        showToast('브라우저 설정에서 알림 권한을 허용해 주세요');
        return;
      }
      if (window.Notification.permission === 'default') {
        try {
          const res = await window.Notification.requestPermission();
          setPermission(res);
          if (res !== 'granted') {
            showToast('알림 권한이 허용되지 않았어요');
            return;
          }
        } catch {
          // 일부 iOS Safari 환경에서는 requestPermission 미지원 — 앱 내 설정으로 저장
        }
      }
    }

    persist({ ...prefs, enabled: true });
    showToast('알림을 켰어요');
  }

  function toggleSub(key: keyof Omit<NotifPrefs, 'enabled'>) {
    const next = { ...prefs, [key]: !prefs[key] };
    persist(next);
  }

  const activeSubCount = SUB_ITEMS.filter((it) => prefs[it.key]).length;
  const summaryText = prefs.enabled
    ? `켜짐 · ${activeSubCount}개 항목 수신`
    : permission === 'denied'
      ? '브라우저 알림 차단됨'
      : '꺼짐 · 탭해서 알림 설정';

  return (
    <div className="soft-card overflow-hidden rounded-[var(--radius-panel)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="notification-settings-tree"
        onClick={() => setOpen((v) => !v)}
        className="group flex min-h-[var(--spacing-10)] w-full cursor-pointer items-center justify-between gap-[var(--spacing-04)] px-[var(--spacing-05)] py-[var(--spacing-04)] text-start text-ink transition hover:bg-surface-2/70 active:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
      >
        <div className="flex min-w-0 items-center gap-[var(--spacing-04)]">
          <span
            className={`flex h-[var(--spacing-08)] w-[var(--spacing-08)] shrink-0 items-center justify-center rounded-[var(--radius-nested)] transition-colors ${
              prefs.enabled ? 'bg-brand-soft text-brand' : 'bg-surface-2 text-ink-muted'
            }`}
          >
            <SketchNotification size={20} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold leading-[1.3] text-ink">알림</p>
            <p className="mt-[var(--spacing-01)] truncate text-[12px] font-medium leading-[1.35] text-ink-muted">
              {summaryText}
            </p>
          </div>
        </div>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 text-ink-muted transition-transform duration-200 ${open ? 'rotate-180 text-brand' : ''}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      <div
        id="notification-settings-tree"
        aria-hidden={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-[440ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          open ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div
            className={`border-t border-line/60 bg-surface-2/25 px-[var(--spacing-05)] py-[var(--spacing-04)] transition-transform duration-[440ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              open ? 'translate-y-0' : '-translate-y-2'
            }`}
          >
            <div className="flex items-center justify-between gap-[var(--spacing-03)] rounded-[var(--radius-control)] border border-line/70 bg-surface px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-ink">전체 알림 받기</p>
                <p className="mt-0.5 text-[11px] font-medium text-ink-muted">
                  친구 활동과 맛집 소식을 놓치지 않고 받아요
                </p>
              </div>
              <Switch
                checked={prefs.enabled}
                disabled={!open}
                label="전체 알림 받기"
                onToggle={() => void toggleMaster()}
              />
            </div>

            <ul className="mt-[var(--spacing-03)] flex flex-col gap-[var(--spacing-02)] pl-2">
              {SUB_ITEMS.map((item, idx) => {
                const isLast = idx === SUB_ITEMS.length - 1;
                return (
                  <li key={item.key} className="relative flex items-center justify-between gap-[var(--spacing-03)] pl-5 py-1">
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-1 top-0 w-px bg-line ${isLast ? 'h-1/2' : 'h-full'}`}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1 top-1/2 h-px w-3 bg-line"
                    />
                    <div className="min-w-0">
                      <p className={`text-xs font-bold ${prefs.enabled ? 'text-ink' : 'text-ink-muted'}`}>
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-ink-muted">{item.desc}</p>
                    </div>
                    <Switch
                      checked={prefs.enabled && prefs[item.key]}
                      disabled={!open || !prefs.enabled}
                      label={item.label}
                      onToggle={() => toggleSub(item.key)}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
