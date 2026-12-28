'use client';
// 화면 진입 시 session_started(platform) 1회(tech_design 7절). AppShell 밖 화면(온보딩, /m 회원 열람)에서 쓴다.
import { useEffect } from 'react';
import { startSession } from '@/lib/track-client';
import type { Platform } from '@/types/api';

export function SessionStart({ platform }: { platform: Platform }) {
  useEffect(() => {
    startSession(platform);
  }, [platform]);
  return null;
}
