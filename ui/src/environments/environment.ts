// Production environment configuration
export const environment = {
  production: true,
  apiUrl: 'https://api.lendingloop.com',
  // Fill in after creating the Cognito user pool. null keeps the legacy email/password login.
  cognito: null as null | { domain: string; clientId: string; redirectUri: string; logoutUri: string; providers: string[] }
};
