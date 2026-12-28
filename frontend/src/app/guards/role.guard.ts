import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Rol } from '../models/api.models';
import { AuthService } from '../services/auth.service';

export function roleGuard(requiredRole: Rol): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    return auth.role() === requiredRole || inject(Router).parseUrl('/profil');
  };
}
