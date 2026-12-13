import { Component } from '@angular/core';

import { RouterModule } from '@angular/router';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-landing-navbar',
  standalone: true,
  imports: [RouterModule],
  template: `
    <nav class="landing-navbar">
      <div class="navbar-brand">
        <img src="assets/logo-mark.png" alt="" class="brand-logo">
        <span class="brand-name">LendingLoop</span>
      </div>
      <div class="navbar-links">
        @if (!isAuthenticated) {
          <a routerLink="/login" class="nav-link login-link">Log in</a>
          <a routerLink="/register" class="nav-link register-cta">Get Started</a>
        }
        @if (isAuthenticated) {
          <a routerLink="/loops" class="nav-link go-to-app-link">Go to App</a>
        }
      </div>
    </nav>
    `,
  styles: [`
    .landing-navbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1rem 2rem;
      background: var(--ll-bg);
      box-shadow: 0 1px 0 rgba(36,60,78,0.12);
    }
    .navbar-brand {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }
    .brand-logo {
      height: 36px;
      width: auto;
    }
    .brand-name {
      font-size: 1.4rem;
      font-weight: 700;
      color: var(--ll-navy);
    }
    .navbar-links {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .nav-link {
      text-decoration: none;
      color: var(--ll-navy);
      font-weight: 500;
    }
    .register-cta {
      background: var(--ll-primary);
      color: #fff;
      padding: 0.4rem 1rem;
      border-radius: 4px;
    }
  `]
})
export class LandingNavbarComponent {
  isAuthenticated: boolean;

  constructor(private authService: AuthService) {
    this.isAuthenticated = this.authService.isAuthenticated();
  }
}
