// Auth.js(next-auth v5) 진입점. 로컬·QA용 dev 로그인(Credentials, id "dev")만 등록한다(Q-04).
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { authConfig } from './auth.config';
import { authorizeDevLogin, isDevLoginEnabled } from './server/dev-login';

const devProvider = Credentials({
  id: 'dev',
  name: 'dev',
  credentials: {
    userId: { label: 'userId', type: 'text' },
    newUserName: { label: 'newUserName', type: 'text' },
  },
  authorize: (credentials) => authorizeDevLogin(credentials ?? {}),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: isDevLoginEnabled() ? [devProvider] : [],
});
