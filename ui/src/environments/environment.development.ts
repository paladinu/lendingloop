// Development environment configuration
export const environment = {
  production: false,
  apiUrl: 'https://local-api.lendingloop.com:8444',
  cognito: null as null | { domain: string; clientId: string; redirectUri: string; logoutUri: string; providers: string[] }
};
