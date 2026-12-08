import { Injectable, inject } from '@angular/core';
import { Tarea } from '../models/tarea.model';
import { AuthService } from './auth.service';
import { CifradoService } from './cifrado.service';
import { DiagnosticoService } from './diagnostico.service';
import { PREFERENCES_PLUGIN } from './preferences.token';

/**
 * Guarda las tareas en el dispositivo usando Capacitor Preferences con cifrado AES-256-GCM.
 * - Las tareas se mantienen offline y están aisladas por usuario (`tareas_<usuario>`).
 * - Los datos sensibles (título, descripción, foto y coordenadas GPS) se cifran en reposo.
 * - Detecta alteraciones o manipulación (tampering) mediante la etiqueta de integridad GCM.
 */
@Injectable({ providedIn: 'root' })
export class AlmacenamientoService {
  private preferences = inject(PREFERENCES_PLUGIN);
  private auth = inject(AuthService);
  private cifrado = inject(CifradoService);
  private diagnostico = inject(DiagnosticoService);

  ultimoEstadoIntegridad: 'ok' | 'sin-datos' | 'error-integridad' = 'sin-datos';

  private get clave(): string {
    return `tareas_${this.auth.usuarioActual ?? 'invitado'}`;
  }

  private get secretoUsuario(): string {
    // Clave determinística derivada del usuario para persistir entre reinicios de la app
    const usuario = this.auth.usuarioActual ?? 'invitado';
    return `MyAppU3-VaultKey::${usuario}::AES256GCM`;
  }

  async cargarTareas(): Promise<Tarea[]> {
    return this.diagnostico.medirOperacion('Cargar tareas (AES-256-GCM)', 'SEGURIDAD', async () => {
      const { value } = await this.preferences.get({ key: this.clave });
      if (!value) {
        this.ultimoEstadoIntegridad = 'sin-datos';
        return [];
      }

      if (this.cifrado.esPaqueteCifrado(value)) {
        try {
          const jsonPlano = await this.cifrado.descifrar(value, this.secretoUsuario);
          this.ultimoEstadoIntegridad = 'ok';
          return JSON.parse(jsonPlano) as Tarea[];
        } catch (error) {
          this.ultimoEstadoIntegridad = 'error-integridad';
          this.diagnostico.registrar(
            'security',
            'SEGURIDAD',
            `Alerta de integridad en ${this.clave}: posible manipulación de datos cifrados`,
            error instanceof Error ? error.message : String(error)
          );
          throw error;
        }
      }

      // Migración transparente de datos antiguos sin cifrar (Unidad 2 -> Unidad 3)
      const tareasLegacy = JSON.parse(value) as Tarea[];
      await this.guardarTareas(tareasLegacy);
      this.diagnostico.registrar('security', 'SEGURIDAD', `Datos migrados a almacenamiento cifrado AES-256-GCM (${this.clave})`);
      this.ultimoEstadoIntegridad = 'ok';
      return tareasLegacy;
    });
  }

  async guardarTareas(tareas: Tarea[]): Promise<void> {
    await this.diagnostico.medirOperacion('Guardar tareas (AES-256-GCM)', 'SEGURIDAD', async () => {
      const tareasSanitizadas = tareas.map((t) => this.sanitizarTarea(t));
      const cifrado = await this.cifrado.cifrar(JSON.stringify(tareasSanitizadas), this.secretoUsuario);

      try {
        await this.preferences.set({ key: this.clave, value: cifrado });
        this.ultimoEstadoIntegridad = 'ok';
      } catch {
        // Si alguna foto supera la cuota del navegador, se recorta y se vuelve a cifrar
        const livianas = tareasSanitizadas.map((t) => ({
          ...t,
          foto: t.foto && t.foto.length > 80_000 ? undefined : t.foto,
        }));
        const cifradoLiviano = await this.cifrado.cifrar(JSON.stringify(livianas), this.secretoUsuario);
        await this.preferences.set({ key: this.clave, value: cifradoLiviano });
        this.ultimoEstadoIntegridad = 'ok';
        this.diagnostico.registrar('warn', 'RENDIMIENTO', 'Se omitió una foto pesada para respetar la cuota local');
      }
    });
  }

  /** Inspecciona el valor crudo almacenado para auditorías de seguridad. */
  async obtenerValorCrudoAlmacenado(): Promise<string | null> {
    const { value } = await this.preferences.get({ key: this.clave });
    return value;
  }

  private sanitizarTarea(tarea: Tarea): Tarea {
    const fotoValida = tarea.foto && this.cifrado.validarUrlSegura(tarea.foto) ? tarea.foto : undefined;
    return {
      ...tarea,
      titulo: this.cifrado.sanitizarTexto(tarea.titulo),
      descripcion: this.cifrado.sanitizarTexto(tarea.descripcion),
      foto: fotoValida,
    };
  }
}
