// Auth.js 공통 설정(엣지 안전: DB·Node 전용 모듈을 가져오지 않는다). 미들웨어와 src/auth.ts가 함께 쓴다.
import type { NextAuthConfig } from 'next-auth';

export const authConfig = {
  session: { strategy: 'jwt' },
  pages: { signIn: '/login' },
  trustHost: true,
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      if (user?.image) token.picture = user.image;
      return token;
    },
    session({ session, token }) {
      if (token.sub && session.user) session.user.id = token.sub;
      if (typeof token.picture === 'string' && session.user) {
        session.user.image = token.picture;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
