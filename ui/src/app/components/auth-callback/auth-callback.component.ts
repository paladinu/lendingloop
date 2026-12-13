import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-auth-callback',
  standalone: true,
  template: `
    @if (errorMessage) {
      <p class="error-message">{{ errorMessage }} <a href="/auth/login">Back to sign in</a></p>
    } @else {
      <p>Signing you in...</p>
    }
  `
})
export class AuthCallbackComponent implements OnInit {
  errorMessage = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const code = params.get('code');
    const state = params.get('state');
    if (params.get('error') || !code || !state) {
      this.errorMessage = params.get('error_description') || 'Sign in failed.';
      return;
    }

    this.authService.completeCognitoLogin(code, state).subscribe({
      next: () => this.navigateAfterLogin(),
      error: () => { this.errorMessage = 'Sign in failed.'; }
    });
  }

  private navigateAfterLogin(): void {
    const intended = this.authService.getIntendedRoute();
    if (intended && !intended.startsWith('/auth') && !intended.startsWith('/login')) {
      this.authService.clearIntendedRoute();
      this.router.navigateByUrl(intended, { replaceUrl: true });
      return;
    }
    this.authService.getPostLoginRoute().subscribe({
      next: r => this.router.navigateByUrl(r.route, { replaceUrl: true }),
      error: () => this.router.navigateByUrl('/loops', { replaceUrl: true })
    });
  }
}
