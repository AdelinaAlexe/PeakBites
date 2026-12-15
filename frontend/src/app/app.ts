import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { BottomNav } from './components/bottom-nav/bottom-nav';

@Component({
  imports: [RouterOutlet, BottomNav],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {}
