import { Injectable, InjectionToken, inject } from '@angular/core';
import { Geolocation, GeolocationPlugin } from '@capacitor/geolocation';
import { Ubicacion } from '../models/tarea.model';
import { DiagnosticoService } from './diagnostico.service';

// Token que permite reemplazar el plugin real por uno simulado en las pruebas
export const GEOLOCATION_PLUGIN = new InjectionToken<GeolocationPlugin>('GeolocationPlugin', {
  providedIn: 'root',
  factory: () => Geolocation,
});

@Injectable({ providedIn: 'root' })
export class UbicacionService {
  private geolocation = inject(GEOLOCATION_PLUGIN);
  private diagnostico = inject(DiagnosticoService);

  /**
   * Obtiene la ubicación GPS actual del dispositivo con validación de rangos geográficos.
   * Devuelve null si el usuario niega el permiso o el GPS no está disponible.
   */
  async obtenerUbicacion(): Promise<Ubicacion | null> {
    return this.diagnostico.medirOperacion('Lectura GPS', 'PERIFERICOS', async () => {
      try {
        const posicion = await this.geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 3000,
          maximumAge: 60000,
        });

        const lat = posicion.coords.latitude;
        const lng = posicion.coords.longitude;
        if (!this.sonCoordenadasValidas(lat, lng)) {
          this.diagnostico.registrar('warn', 'PERIFERICOS', 'Coordenadas GPS fuera de rango válido');
          return null;
        }

        this.diagnostico.registrar(
          'info',
          'PERIFERICOS',
          `Ubicación obtenida: ${lat.toFixed(4)}, ${lng.toFixed(4)}`
        );
        return { latitud: lat, longitud: lng };
      } catch (error) {
        this.diagnostico.registrar(
          'warn',
          'PERIFERICOS',
          'No se pudo obtener ubicación GPS',
          error instanceof Error ? error.message : String(error)
        );
        console.warn('No se pudo obtener la ubicación', error);
        return null;
      }
    });
  }

  /** Valida que latitud esté en [-90, 90] y longitud en [-180, 180]. */
  sonCoordenadasValidas(latitud: number, longitud: number): boolean {
    return (
      Number.isFinite(latitud) &&
      Number.isFinite(longitud) &&
      latitud >= -90 &&
      latitud <= 90 &&
      longitud >= -180 &&
      longitud <= 180
    );
  }

  // Genera un enlace HTTPS seguro a Google Maps para ver la ubicación
  urlMapa(ubicacion: Ubicacion): string {
    const lat = encodeURIComponent(String(ubicacion.latitud));
    const lng = encodeURIComponent(String(ubicacion.longitud));
    return `https://www.google.com/maps?q=${lat},${lng}`;
  }
}
