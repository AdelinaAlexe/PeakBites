import { Injectable } from '@angular/core';
import FeatureLayer, { type FeatureLayerProperties } from '@arcgis/core/layers/FeatureLayer';
import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Polygon from '@arcgis/core/geometry/Polygon';
import Polyline from '@arcgis/core/geometry/Polyline';
import { environment } from '../../environments/environment';
import { LOCAL_FIELDS as F, LocalFilters } from '../models/local.model';
import { generateMockLocaluri, generateMockTrasee, generateMockZone } from './mock-data';

export interface PeakLayers {
  localuri: FeatureLayer;
  zone: FeatureLayer;
  trasee: FeatureLayer;
}

const WGS84 = { wkid: 4326 };

@Injectable({ providedIn: 'root' })
export class MapLayersService {
  createLayers(): PeakLayers {
    const urls = environment.layers;
    return {
      zone: urls.zoneUrl ? this.zoneLayer({ url: urls.zoneUrl }) : this.zoneLayer(this.mockZoneSource()),
      trasee: urls.traseeUrl ? this.traseeLayer({ url: urls.traseeUrl }) : this.traseeLayer(this.mockTraseeSource()),
      localuri: urls.localuriUrl
        ? this.localuriLayer({ url: urls.localuriUrl })
        : this.localuriLayer(this.mockLocaluriSource()),
    };
  }

  /** Builds a SQL where clause from validated filters. Values are escaped. */
  buildDefinitionExpression(f: LocalFilters): string {
    const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
    const parts: string[] = [];
    if (f.tipuri.length) parts.push(`${F.tipLocal} IN (${f.tipuri.map(q).join(', ')})`);
    if (f.specific) parts.push(`${F.specificCulinar} = ${q(f.specific)}`);
    if (f.masiv) parts.push(`${F.masiv} = ${q(f.masiv)}`);
    if (f.altitudineMax !== null) parts.push(`${F.altitudine} <= ${Math.floor(f.altitudineMax)}`);
    return parts.join(' AND ');
  }

  // ---------- layer factories ----------

  private localuriLayer(props: FeatureLayerProperties): FeatureLayer {
    return new FeatureLayer({
      ...props,
      title: 'Localuri montane',
      outFields: ['*'],
      // Details are shown in the custom LocalDetails side panel (with reviews) instead of the default popup.
      popupEnabled: false,
      renderer: {
        type: 'simple',
        symbol: { type: 'simple-marker', size: 11, color: '#e8712c', outline: { color: '#ffffff', width: 1.5 } },
      },
      popupTemplate: {
        title: `{${F.nume}}`,
        content: [
          {
            type: 'fields',
            fieldInfos: [
              { fieldName: F.tipLocal, label: 'Tip local' },
              { fieldName: F.specificCulinar, label: 'Specific culinar' },
              { fieldName: F.masiv, label: 'Masiv' },
              { fieldName: F.altitudine, label: 'Altitudine (m)' },
            ],
          },
        ],
      },
    });
  }

  private zoneLayer(props: FeatureLayerProperties): FeatureLayer {
    return new FeatureLayer({
      ...props,
      title: 'Zone montane',
      outFields: ['*'],
      opacity: 0.6,
      renderer: {
        type: 'simple',
        symbol: { type: 'simple-fill', color: [46, 125, 80, 0.18], outline: { color: [46, 125, 80, 0.8], width: 1.5 } },
      },
      popupTemplate: { title: '{nume}' },
    });
  }

  private traseeLayer(props: FeatureLayerProperties): FeatureLayer {
    return new FeatureLayer({
      ...props,
      title: 'Trasee montane',
      outFields: ['*'],
      renderer: {
        type: 'simple',
        symbol: { type: 'simple-line', color: '#c0392b', width: 2.5, style: 'short-dash' },
      },
      popupTemplate: { title: '{nume}', content: 'Dificultate: {dificultate}' },
    });
  }

  // ---------- MOCK sources (used when URL is empty) ----------

  private mockLocaluriSource(): FeatureLayerProperties {
    return {
      source: generateMockLocaluri().map(
        (p) => new Graphic({ geometry: new Point({ longitude: p.lon, latitude: p.lat }), attributes: p.attributes }),
      ),
      objectIdField: 'ObjectID',
      geometryType: 'point',
      spatialReference: WGS84,
      fields: [
        { name: 'ObjectID', type: 'oid' },
        { name: F.nume, type: 'string', alias: 'Nume' },
        { name: F.tipLocal, type: 'string', alias: 'Tip local' },
        { name: F.specificCulinar, type: 'string', alias: 'Specific culinar' },
        { name: F.masiv, type: 'string', alias: 'Masiv' },
        { name: F.altitudine, type: 'integer', alias: 'Altitudine' },
      ],
    };
  }

  private mockZoneSource(): FeatureLayerProperties {
    return {
      source: generateMockZone().map(
        (z) => new Graphic({ geometry: new Polygon({ rings: z.rings, spatialReference: WGS84 }), attributes: z.attributes }),
      ),
      objectIdField: 'ObjectID',
      geometryType: 'polygon',
      spatialReference: WGS84,
      fields: [
        { name: 'ObjectID', type: 'oid' },
        { name: 'nume', type: 'string' },
      ],
    };
  }

  private mockTraseeSource(): FeatureLayerProperties {
    return {
      source: generateMockTrasee().map(
        (t) => new Graphic({ geometry: new Polyline({ paths: t.paths, spatialReference: WGS84 }), attributes: t.attributes }),
      ),
      objectIdField: 'ObjectID',
      geometryType: 'polyline',
      spatialReference: WGS84,
      fields: [
        { name: 'ObjectID', type: 'oid' },
        { name: 'nume', type: 'string' },
        { name: 'dificultate', type: 'string' },
      ],
    };
  }
}
