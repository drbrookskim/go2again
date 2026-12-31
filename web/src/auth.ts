// Auth.js(next-auth v5) 진입점.
// Google OAuth(AUTH_GOOGLE_ID/SECRET 또는 GOOGLE_CLIENT_ID/SECRET) 설정 시 Google 로그인을 활성화하고,
// 로컬·QA 환경에서만 dev 로그인(Credentials, id "dev")을 보조 등록한다(운영 배포 시 자동 비활성).
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import { authConfig } from './auth.config';
import { prisma } from './server/db';
import { authorizeDevLogin, isDevLoginEnabled } from './server/dev-login';
import { generateHandle } from './server/handles';

export function getGoogleOAuthConfig(env: Record<string, string | undefined> = process.env) {
  const clientId = (env.AUTH_GOOGLE_ID || env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (env.AUTH_GOOGLE_SECRET || env.GOOGLE_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function isGoogleAuthEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return getGoogleOAuthConfig(env) !== null;
}

const googleConfig = getGoogleOAuthConfig();

const devProvider = Credentials({
  id: 'dev',
  name: 'dev',
  credentials: {
    userId: { label: 'userId', type: 'text' },
    newUserName: { label: 'newUserName', type: 'text' },
  },
  authorize: (credentials) => authorizeDevLogin(credentials ?? {}),
});

const providers = [
  ...(googleConfig
    ? [
        Google({
          clientId: googleConfig.clientId,
          clientSecret: googleConfig.clientSecret,
          authorization: {
            params: {
              prompt: 'select_account',
            },
          },
        }),
      ]
    : []),
  ...(isDevLoginEnabled() ? [devProvider] : []),
];

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account, profile }) {
      if (account?.provider !== 'google' || !account.providerAccountId) return true;
      const picture =
        typeof user.image === 'string' && user.image.trim()
          ? user.image.trim()
          : profile && typeof (profile as { picture?: unknown }).picture === 'string'
            ? (profile as { picture: string }).picture.trim()
            : null;
      const existing = await prisma.account.findUnique({
        where: {
          provider_providerAccountId: {
            provider: 'google',
            providerAccountId: account.providerAccountId,
          },
        },
        select: { userId: true },
      });
      if (existing) {
        user.id = existing.userId;
        if (picture) {
          await prisma.user.update({
            where: { id: existing.userId },
            data: { image: picture },
          });
        }
        return true;
      }

      const fallbackName = user.email ? user.email.split('@')[0] : '사용자';
      const name = (user.name?.trim() || fallbackName || '사용자').slice(0, 20);
      const handle = await generateHandle(prisma);
      const created = await prisma.user.create({
        data: {
          name,
          handle,
          ...(picture ? { image: picture } : {}),
          accounts: {
            create: {
              type: account.type ?? 'oauth',
              provider: 'google',
              providerAccountId: account.providerAccountId,
              access_token: account.access_token ?? null,
              refresh_token: account.refresh_token ?? null,
              expires_at: account.expires_at ?? null,
              token_type: account.token_type ?? null,
              scope: account.scope ?? null,
              id_token: account.id_token ?? null,
              session_state:
                typeof account.session_state === 'string' ? account.session_state : null,
            },
          },
        },
        select: { id: true },
      });
      user.id = created.id;
      return true;
    },
    async jwt({ token, user, account, profile }) {
      if (user?.id) token.sub = user.id;
      if (typeof user?.image === 'string' && user.image) {
        token.picture = user.image;
      } else if (
        account?.provider === 'google' &&
        profile &&
        typeof (profile as { picture?: unknown }).picture === 'string'
      ) {
        token.picture = (profile as { picture: string }).picture;
      }
      return token;
    },
  },
});
