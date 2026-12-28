// vi.mock('@/server/auth-session', () => sessionMockModule) 와 함께 쓴다.
let currentUserId: string | null = null;

export function setSessionUser(userId: string | null) {
  currentUserId = userId;
}

export const sessionMockModule = {
  getSessionUserId: async () => currentUserId,
  getSessionUser: async () => null,
};
