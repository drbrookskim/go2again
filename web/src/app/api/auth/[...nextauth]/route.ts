// Auth.js 기본 라우트(/api/auth/*). 계약 C-1 응답 형식을 따르지 않는다(api_contract G절).
import { handlers } from '@/auth';

export const { GET, POST } = handlers;
