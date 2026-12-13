import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject, tap, catchError, throwError, switchMap } from 'rxjs';
import {
    LoginRequest,
    RegisterRequest,
    AuthResponse,
    RegisterResponse,
    UserProfile,
    VerifyEmailRequest,
    VerificationResponse
} from '../models/auth.interface';
import { environment } from '../../environments/environment';

@Injectable({
    providedIn: 'root'
})
export class AuthService {
    private readonly API_URL = `${environment.apiUrl}/api/auth`;
    private readonly TOKEN_KEY = 'auth_token';
    private readonly USER_KEY = 'current_user';
    private readonly INTENDED_ROUTE_KEY = 'intended_route';
    private readonly PKCE_KEY = 'pkce_verifier';
    private readonly STATE_KEY = 'oauth_state';

    private currentUserSubject = new BehaviorSubject<UserProfile | null>(null);
    public currentUser$ = this.currentUserSubject.asObservable();

    constructor(private http: HttpClient) {
        this.loadStoredUser();
    }

    login(email: string, password: string): Observable<AuthResponse> {
        const loginRequest: LoginRequest = { email, password };

        console.log('AuthService - attempting login for:', email);
        console.log('AuthService - API URL:', `${this.API_URL}/login`);

        return this.http.post<AuthResponse>(`${this.API_URL}/login`, loginRequest)
            .pipe(
                tap(response => {
                    console.log('AuthService - login successful, response:', response);
                    this.storeAuthData(response);
                }),
                catchError(error => {
                    console.error('AuthService - login error:', error);
                    console.error('AuthService - error status:', error.status);
                    console.error('AuthService - error body:', error.error);
                    return throwError(() => error);
                })
            );
    }

    register(userData: RegisterRequest): Observable<RegisterResponse> {
        return this.http.post<RegisterResponse>(`${this.API_URL}/register`, userData)
            .pipe(
                catchError(error => {
                    console.error('Registration error:', error);
                    return throwError(() => error);
                })
            );
    }

    get cognitoEnabled(): boolean {
        return !!environment.cognito;
    }

    /** Redirects to the Cognito hosted UI (authorization code + PKCE). provider: 'Google', 'Facebook', ...; omit for email sign-in. */
    async startCognitoLogin(provider?: string, signUp = false): Promise<void> {
        const cfg = environment.cognito;
        if (!cfg) { return; }
        const verifier = this.randomString(64);
        const state = this.randomString(24);
        sessionStorage.setItem(this.PKCE_KEY, verifier);
        sessionStorage.setItem(this.STATE_KEY, state);
        const challenge = await this.sha256Base64Url(verifier);
        const params = new URLSearchParams({
            response_type: 'code',
            client_id: cfg.clientId,
            redirect_uri: cfg.redirectUri,
            scope: 'openid email profile',
            state,
            code_challenge: challenge,
            code_challenge_method: 'S256'
        });
        if (provider) { params.set('identity_provider', provider); }
        const path = signUp ? 'signup' : 'oauth2/authorize';
        window.location.assign(`https://${cfg.domain}/${path}?${params}`);
    }

    /** Exchanges the authorization code for tokens and loads the local user. */
    completeCognitoLogin(code: string, state: string): Observable<UserProfile> {
        const cfg = environment.cognito;
        const verifier = sessionStorage.getItem(this.PKCE_KEY);
        const expectedState = sessionStorage.getItem(this.STATE_KEY);
        sessionStorage.removeItem(this.PKCE_KEY);
        sessionStorage.removeItem(this.STATE_KEY);
        if (!cfg || !verifier || !expectedState || expectedState !== state) {
            return throwError(() => new Error('Invalid sign-in state'));
        }
        const body = new URLSearchParams({
            grant_type: 'authorization_code',
            client_id: cfg.clientId,
            code,
            redirect_uri: cfg.redirectUri,
            code_verifier: verifier
        });
        return this.http.post<{ id_token: string }>(`https://${cfg.domain}/oauth2/token`, body.toString(), {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        }).pipe(
            tap(res => localStorage.setItem(this.TOKEN_KEY, res.id_token)),
            switchMap(() => this.refreshCurrentUser())
        );
    }

    logout(): void {
        const cfg = environment.cognito;
        if (cfg) {
            this.clearAuthData();
            window.location.assign(`https://${cfg.domain}/logout?client_id=${cfg.clientId}&logout_uri=${encodeURIComponent(cfg.logoutUri)}`);
            return;
        }
        // Call logout endpoint
        this.http.post(`${this.API_URL}/logout`, {}).subscribe({
            next: () => {
                this.clearAuthData();
            },
            error: (error) => {
                console.error('Logout error:', error);
                // Clear local data even if server call fails
                this.clearAuthData();
            }
        });
    }

    getCurrentUser(): Observable<UserProfile | null> {
        return this.currentUser$;
    }

    refreshCurrentUser(): Observable<UserProfile> {
        return this.http.get<UserProfile>(`${this.API_URL}/me`).pipe(
            tap(user => {
                localStorage.setItem(this.USER_KEY, JSON.stringify(user));
                this.currentUserSubject.next(user);
            })
        );
    }

    isAuthenticated(): boolean {
        const token = this.getToken();
        console.log('AuthService - checking authentication, token exists:', !!token);

        if (!token) {
            return false;
        }

        // Check if token is expired
        try {
            const payload = JSON.parse(atob(token.split('.')[1]));
            const currentTime = Math.floor(Date.now() / 1000);
            // Add a small buffer (30 seconds) to account for clock skew
            const isValid = payload.exp > (currentTime - 30);

            // Convert timestamps to readable dates for debugging
            const expDate = new Date(payload.exp * 1000);
            const currentDate = new Date(currentTime * 1000);

            console.log('AuthService - token validation:', {
                exp: payload.exp,
                currentTime: currentTime,
                expDate: expDate.toISOString(),
                currentDate: currentDate.toISOString(),
                timeDifference: payload.exp - currentTime,
                isValid: isValid
            });
            return isValid;
        } catch (error) {
            console.error('Error parsing token:', error);
            return false;
        }
    }

    verifyEmail(token: string): Observable<VerificationResponse> {
        const verifyRequest: VerifyEmailRequest = { token };

        return this.http.post<VerificationResponse>(`${this.API_URL}/verify-email`, verifyRequest)
            .pipe(
                catchError(error => {
                    console.error('Email verification error:', error);
                    return throwError(() => error);
                })
            );
    }

    resendVerificationEmail(email: string): Observable<{ message: string }> {
        const resendRequest = { email };

        return this.http.post<{ message: string }>(`${this.API_URL}/resend-verification`, resendRequest)
            .pipe(
                catchError(error => {
                    console.error('Resend verification email error:', error);
                    return throwError(() => error);
                })
            );
    }

    getToken(): string | null {
        const token = localStorage.getItem(this.TOKEN_KEY);
        console.log('AuthService - getToken called, token exists:', !!token);
        return token;
    }

    setIntendedRoute(route: string): void {
        sessionStorage.setItem(this.INTENDED_ROUTE_KEY, route);
    }

    getIntendedRoute(): string | null {
        return sessionStorage.getItem(this.INTENDED_ROUTE_KEY);
    }

    clearIntendedRoute(): void {
        sessionStorage.removeItem(this.INTENDED_ROUTE_KEY);
    }

    getPostLoginRoute(): Observable<{ route: string }> {
        return this.http.get<{ route: string }>(`${this.API_URL}/post-login-route`);
    }

    private storeAuthData(authResponse: AuthResponse): void {
        console.log('AuthService - storing auth data');
        console.log('AuthService - token:', authResponse.token.substring(0, 20) + '...');
        localStorage.setItem(this.TOKEN_KEY, authResponse.token);
        localStorage.setItem(this.USER_KEY, JSON.stringify(authResponse.user));
        this.currentUserSubject.next(authResponse.user);
        console.log('AuthService - token stored, can retrieve:', !!this.getToken());
    }

    private clearAuthData(): void {
        localStorage.removeItem(this.TOKEN_KEY);
        localStorage.removeItem(this.USER_KEY);
        this.currentUserSubject.next(null);
    }

    private randomString(length: number): string {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
        const bytes = new Uint8Array(length);
        crypto.getRandomValues(bytes);
        // 256 % 66 bias is negligible for a 64+ char verifier
        return Array.from(bytes, b => chars[b % chars.length]).join('');
    }

    private async sha256Base64Url(input: string): Promise<string> {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
        return btoa(String.fromCharCode(...new Uint8Array(digest)))
            .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    private loadStoredUser(): void {
        const storedUser = localStorage.getItem(this.USER_KEY);
        if (storedUser && this.isAuthenticated()) {
            try {
                const user = JSON.parse(storedUser);
                this.currentUserSubject.next(user);
            } catch (error) {
                console.error('Error parsing stored user:', error);
                this.clearAuthData();
            }
        } else {
            this.clearAuthData();
        }
    }
}