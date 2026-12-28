// 로그인이 필요한 (app) 그룹 경로(tech_design 4절). 미들웨어 인증 가드가 쓴다. 엣지 안전.
const APP_PATH_PREFIXES = ['/home', '/records', '/friends', '/places', '/me', '/pick', '/onboarding'];

export function isAppPath(pathname: string): boolean {
  return APP_PATH_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
