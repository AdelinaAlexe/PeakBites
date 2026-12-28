import { Routes } from '@angular/router';
import { roleGuard } from './guards/role.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'harta', pathMatch: 'full' },
  {
    path: 'harta',
    title: 'Hartă | PeakBites',
    loadComponent: () => import('./pages/map/map.page').then((m) => m.MapPage),
  },
  {
    path: 'feed',
    title: 'Feed | PeakBites',
    loadComponent: () => import('./pages/feed/feed.page').then((m) => m.FeedPage),
  },
  {
    path: 'statistici',
    title: 'Statistici | PeakBites',
    loadComponent: () => import('./pages/dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  {
    path: 'profil',
    title: 'Profil | PeakBites',
    loadComponent: () => import('./pages/profile/profile.page').then((m) => m.ProfilePage),
  },
  {
    path: 'proprietar',
    title: 'Panou Proprietar | PeakBites',
    canActivate: [roleGuard('proprietar')],
    loadComponent: () => import('./pages/owner-panel/owner-panel.page').then((m) => m.OwnerPanelPage),
  },
  {
    path: 'admin',
    title: 'Panou Admin | PeakBites',
    canActivate: [roleGuard('admin')],
    loadComponent: () => import('./pages/admin-panel/admin-panel.page').then((m) => m.AdminPanelPage),
  },
  { path: '**', redirectTo: 'harta' },
];
