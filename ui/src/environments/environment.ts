// Production environment configuration
export const environment = {
  production: true,
  apiUrl: 'https://api.lendingloop.org',
  // Production Cognito pool. null keeps the legacy email/password login.
  cognito: {
    domain: 'lendingloop-56627.auth.us-east-1.amazoncognito.com',
    clientId: 'oi0h4olcoegbr6ui0fj4sk396',
    redirectUri: 'https://lendingloop.org/auth/callback',
    logoutUri: 'https://lendingloop.org/auth/login',
    providers: [] as string[]
  } as null | { domain: string; clientId: string; redirectUri: string; logoutUri: string; providers: string[] }
};
