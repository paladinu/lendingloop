// Development environment configuration
export const environment = {
  production: false,
  apiUrl: 'https://local-api.lendingloop.com:8444',
  cognito: {
    domain: 'lendingloop-56627.auth.us-east-1.amazoncognito.com',
    clientId: 'oi0h4olcoegbr6ui0fj4sk396',
    redirectUri: 'https://local-www.lendingloop.com:4200/auth/callback',
    logoutUri: 'https://local-www.lendingloop.com:4200/auth/login',
    providers: [] as string[]
  } as null | { domain: string; clientId: string; redirectUri: string; logoutUri: string; providers: string[] }
};
