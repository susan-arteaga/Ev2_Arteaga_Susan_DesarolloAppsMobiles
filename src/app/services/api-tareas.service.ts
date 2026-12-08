import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { DatosAdicionalesTarea, PrioridadTarea, Tarea } from '../models/tarea.model';
import { CifradoService } from './cifrado.service';
import { DiagnosticoService } from './diagnostico.service';

// API externa JSONPlaceholder
interface TodoApi {
  userId: number;
  id: number;
  title: string;
  completed: boolean;
}

interface UsuarioApi {
  id: number;
  name: string;
  email: string;
  company?: { name: string };
}

export type EstadoSincronizacion = 'inactivo' | 'sincronizando' | 'sincronizado' | 'offline' | 'error';

/**
 * Servicio de comunicación con API externa (Evaluación U3):
 * - Importación de tareas + obtención de datos adicionales (autor, correo, empresa, prioridad).
 * - Sincronización manual y automática en tiempo real con detección de conectividad online/offline.
 * - Sanitización de respuestas externas y medición de latencia en DiagnosticoService.
 */
@Injectable({ providedIn: 'root' })
export class ApiTareasService {
  private http = inject(HttpClient);
  private cifrado = inject(CifradoService);
  private diagnostico = inject(DiagnosticoService);
  private apiUrl = environment.apiUrl;

  private readonly enLineaSubject = new BehaviorSubject<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  private readonly estadoSyncSubject = new BehaviorSubject<EstadoSincronizacion>('inactivo');
  private readonly ultimaSyncSubject = new BehaviorSubject<string | null>(null);

  readonly enLinea$ = this.enLineaSubject.asObservable();
  readonly estadoSync$ = this.estadoSyncSubject.asObservable();
  readonly ultimaSincronizacion$ = this.ultimaSyncSubject.asObservable();

  private intervaloTiempoReal: ReturnType<typeof setInterval> | null = null;
  private onOnlineListener: (() => void) | null = null;
  private onOfflineListener: (() => void) | null = null;
  private tiempoRealActivo = false;

  get estaEnLinea(): boolean {
    return this.enLineaSubject.value;
  }

  get sincronizacionTiempoRealActiva(): boolean {
    return this.tiempoRealActivo;
  }

  get estadoSyncActual(): EstadoSincronizacion {
    return this.estadoSyncSubject.value;
  }

  get ultimaSincronizacion(): string | null {
    return this.ultimaSyncSubject.value;
  }

  /**
   * Importa tareas desde la API externa y obtiene datos adicionales de los usuarios responsables
   * en una sola petición optimizada (/users) para evitar el problema de consultas N+1.
   */
  async importarTareas(cantidad = 5): Promise<Tarea[]> {
    return this.diagnostico.medirOperacion('API Importar + Enriquecer', 'API', async () => {
      const { todos, usuarios } = await firstValueFrom(
        forkJoin({
          todos: this.http.get<TodoApi[]>(`${this.apiUrl}/todos?_limit=${cantidad}`),
          usuarios: this.http.get<UsuarioApi[]>(`${this.apiUrl}/users`).pipe(
            catchError(() => of([] as UsuarioApi[]))
          ),
        })
      );

      const mapaUsuarios = new Map(usuarios.map((u) => [u.id, u]));
      const ahora = new Date().toISOString();

      const tareas = todos.map((todo) => {
        const autor = mapaUsuarios.get(todo.userId);
        const prioridad: PrioridadTarea = todo.completed
          ? 'baja'
          : todo.id % 2 === 0
            ? 'alta'
            : 'media';

        const datosAdicionales: DatosAdicionalesTarea = {
          autorNombre: autor ? this.cifrado.sanitizarTexto(autor.name) : `Usuario #${todo.userId}`,
          autorEmail: autor ? this.cifrado.sanitizarTexto(autor.email) : undefined,
          empresa: autor?.company?.name ? this.cifrado.sanitizarTexto(autor.company.name) : undefined,
          prioridad,
          ultimaSincronizacion: ahora,
        };

        return {
          id: Date.now() + todo.id,
          titulo: this.cifrado.sanitizarTexto(todo.title),
          descripcion: `Importada desde la API (${todo.completed ? 'completada' : 'pendiente'})`,
          fechaCreacion: ahora,
          sincronizada: true,
          origen: 'api' as const,
          datosAdicionales,
        };
      });

      this.diagnostico.registrar(
        'info',
        'API',
        `Importadas ${tareas.length} tareas con metadatos de ${usuarios.length} usuarios`
      );
      return tareas;
    });
  }

  /**
   * Obtiene datos adicionales de la API para enriquecer una tarea individual
   * (autor asignado, correo, empresa y conteo de comentarios relacionados).
   */
  async obtenerDatosAdicionales(referenciaId = 1): Promise<DatosAdicionalesTarea> {
    const userId = ((Math.abs(referenciaId) % 10) || 1);
    const postId = ((Math.abs(referenciaId) % 100) || 1);

    return this.diagnostico.medirOperacion('API Datos Adicionales', 'API', async () => {
      const { usuario, comentarios } = await firstValueFrom(
        forkJoin({
          usuario: this.http.get<UsuarioApi>(`${this.apiUrl}/users/${userId}`),
          comentarios: this.http.get<unknown[]>(`${this.apiUrl}/posts/${postId}/comments`).pipe(
            catchError(() => of([]))
          ),
        })
      );

      return {
        autorNombre: this.cifrado.sanitizarTexto(usuario.name),
        autorEmail: this.cifrado.sanitizarTexto(usuario.email),
        empresa: usuario.company?.name ? this.cifrado.sanitizarTexto(usuario.company.name) : undefined,
        prioridad: comentarios.length >= 5 ? 'alta' : 'media',
        comentariosCount: comentarios.length,
        ultimaSincronizacion: new Date().toISOString(),
      };
    });
  }

  /**
   * Envía a la API remota las tareas que aún no están sincronizadas.
   * Devuelve la cantidad de tareas enviadas.
   */
  async sincronizarTareas(tareas: Tarea[]): Promise<number> {
    if (!this.estaEnLinea) {
      this.estadoSyncSubject.next('offline');
      throw new Error('Sin conexión a internet');
    }

    const pendientes = tareas.filter((t) => !t.sincronizada);
    if (pendientes.length === 0) {
      this.estadoSyncSubject.next('sincronizado');
      return 0;
    }

    this.estadoSyncSubject.next('sincronizando');

    return this.diagnostico.medirOperacion('API Sincronizar Tareas', 'API', async () => {
      try {
        const envios = pendientes.map((tarea) =>
          this.http.post(`${this.apiUrl}/todos`, {
            title: this.cifrado.sanitizarTexto(tarea.titulo),
            description: this.cifrado.sanitizarTexto(tarea.descripcion),
            latitude: tarea.ubicacion?.latitud ?? null,
            longitude: tarea.ubicacion?.longitud ?? null,
            hasPhoto: !!tarea.foto, // No se envía la imagen completa para ahorrar ancho de banda
            priority: tarea.datosAdicionales?.prioridad ?? 'media',
            createdAt: tarea.fechaCreacion,
            completed: false,
          })
        );

        await firstValueFrom(forkJoin(envios));
        const ahora = new Date().toISOString();
        pendientes.forEach((t) => {
          t.sincronizada = true;
          t.datosAdicionales = {
            prioridad: t.datosAdicionales?.prioridad ?? 'media',
            ...t.datosAdicionales,
            ultimaSincronizacion: ahora,
          };
        });

        this.ultimaSyncSubject.next(ahora);
        this.estadoSyncSubject.next('sincronizado');
        this.diagnostico.registrar('info', 'API', `Sincronizadas ${pendientes.length} tareas en el servidor`);
        return pendientes.length;
      } catch (error) {
        this.estadoSyncSubject.next('error');
        throw error;
      }
    });
  }

  /**
   * Activa la sincronización automática en tiempo real:
   * - Escucha cambios de conectividad online/offline.
   * - Ejecuta sincronización automática periódica y al recuperar conexión.
   */
  iniciarSincronizacionTiempoReal(
    obtenerTareas: () => Tarea[],
    alSincronizar?: (enviadas: number) => Promise<void> | void,
    intervaloMs = environment.syncIntervalMs
  ): void {
    this.detenerSincronizacionTiempoReal();
    this.tiempoRealActivo = true;

    const intentarSync = async () => {
      if (!this.tiempoRealActivo || !this.estaEnLinea) return;
      const tareas = obtenerTareas();
      const hayPendientes = tareas.some((t) => !t.sincronizada);
      if (!hayPendientes) return;

      try {
        const enviadas = await this.sincronizarTareas(tareas);
        if (enviadas > 0 && alSincronizar) {
          await alSincronizar(enviadas);
        }
      } catch {
        // Error ya registrado por medirOperacion
      }
    };

    if (typeof window !== 'undefined') {
      this.onOnlineListener = () => {
        this.enLineaSubject.next(true);
        this.diagnostico.registrar('info', 'API', 'Conexión restablecida: ejecutando sincronización automática');
        void intentarSync();
      };
      this.onOfflineListener = () => {
        this.enLineaSubject.next(false);
        this.estadoSyncSubject.next('offline');
        this.diagnostico.registrar('warn', 'API', 'Dispositivo sin conexión: modo offline activo');
      };
      window.addEventListener('online', this.onOnlineListener);
      window.addEventListener('offline', this.onOfflineListener);
    }

    this.intervaloTiempoReal = setInterval(() => {
      void intentarSync();
    }, intervaloMs);

    this.diagnostico.registrar('info', 'API', `Sincronización en tiempo real activada (cada ${intervaloMs / 1000}s)`);
  }

  detenerSincronizacionTiempoReal(): void {
    this.tiempoRealActivo = false;
    if (this.intervaloTiempoReal) {
      clearInterval(this.intervaloTiempoReal);
      this.intervaloTiempoReal = null;
    }
    if (typeof window !== 'undefined') {
      if (this.onOnlineListener) {
        window.removeEventListener('online', this.onOnlineListener);
        this.onOnlineListener = null;
      }
      if (this.onOfflineListener) {
        window.removeEventListener('offline', this.onOfflineListener);
        this.onOfflineListener = null;
      }
    }
  }

  /** Permite simular estado offline/online durante pruebas o desde el panel de diagnóstico. */
  simularConectividad(enLinea: boolean): void {
    this.enLineaSubject.next(enLinea);
    this.estadoSyncSubject.next(enLinea ? 'inactivo' : 'offline');
    this.diagnostico.registrar(
      'info',
      'EMULADOR',
      `Conectividad simulada: ${enLinea ? 'En línea' : 'Sin conexión (offline)'}`
    );
  }
}
