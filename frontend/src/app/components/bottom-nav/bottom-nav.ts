import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatRippleModule } from '@angular/material/core';

interface NavItem {
  path: string;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, MatIconModule, MatRippleModule],
  templateUrl: './bottom-nav.html',
  styleUrl: './bottom-nav.scss',
})
export class BottomNav {
  readonly items: NavItem[] = [
    { path: '/harta', label: 'Hartă', icon: 'map' },
    { path: '/feed', label: 'Feed', icon: 'dynamic_feed' },
    { path: '/statistici', label: 'Statistici', icon: 'insights' },
    { path: '/profil', label: 'Profil', icon: 'person' },
  ];
}
