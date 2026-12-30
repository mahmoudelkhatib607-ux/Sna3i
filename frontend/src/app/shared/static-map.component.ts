import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { IconComponent } from './icon.component';

interface Tile { url: string; left: string; top: string; }

const TILE = 256;

/**
 * Aperçu de carte statique centré sur une position « lat,lng ».
 * Assemble 3×3 tuiles OpenStreetMap autour du point : pas d'iframe ni de bibliothèque,
 * donc un rendu identique sur mobile et sur ordinateur, quelle que soit la taille du conteneur
 * (le composant occupe toute la place de son parent).
 */
@Component({
  selector: 'app-static-map',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (t of tiles; track t.url) {
      <img class="sm-tile" [src]="t.url" [style.left]="t.left" [style.top]="t.top"
           width="256" height="256" alt="" loading="lazy" decoding="async" draggable="false" />
    }
    @if (around) { <span class="sm-around"></span> } @else { <app-icon class="sm-pin" name="place" [size]="34" /> }
    <span class="sm-attr">© OpenStreetMap</span>
  `,
  styles: [`
    /* Carte : positionnement physique (tuiles, repère, crédit en bas à droite), jamais inversé en arabe. */
    :host { position: relative; display: block; height: 100%; overflow: hidden; background: #e8e4dc; direction: ltr; }
    .sm-tile { position: absolute; width: 256px; height: 256px; max-width: none; user-select: none; }
    .sm-pin {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -92%);
      color: #e41e3f; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .45));
    }
    .sm-around { position: absolute; left: 50%; top: 50%; width: 110px; height: 110px; margin: -55px; border-radius: 50%; background: rgba(24, 119, 242, .25); border: 2px solid rgba(24, 119, 242, .6); }
    .sm-attr {
      position: absolute; right: 0; bottom: 0; padding: 1px 5px; font-size: 10px; line-height: 14px;
      color: #333; background: rgba(255, 255, 255, .75); border-top-left-radius: 4px;
    }
  `]
})
export class StaticMapComponent implements OnChanges {
  /** Position au format « lat,lng » (format des messages de type location). */
  @Input({ required: true }) coords!: string;
  @Input() zoom = 16;
  /** Lieu approximatif : un cercle remplace le repère. */
  @Input() around = false;

  tiles: Tile[] = [];

  ngOnChanges() { this.tiles = StaticMapComponent.build(this.coords, this.zoom); }

  private static build(coords: string, zoom: number): Tile[] {
    const [lat, lng] = (coords ?? '').split(',').map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];

    // Projection Web Mercator : position du point en pixels dans le monde au niveau de zoom.
    const n = 2 ** zoom;
    const phi = Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180;
    const px = (lng + 180) / 360 * n * TILE;
    const py = (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2 * n * TILE;
    const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
    const ox = px - tx * TILE, oy = py - ty * TILE;

    const tiles: Tile[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      const y = ty + dy;
      if (y < 0 || y >= n) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const x = ((tx + dx) % n + n) % n;
        tiles.push({
          url: `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`,
          left: `calc(50% + ${Math.round(dx * TILE - ox)}px)`,
          top: `calc(50% + ${Math.round(dy * TILE - oy)}px)`
        });
      }
    }
    return tiles;
  }
}
