import { ErrorHandler, Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';

export type NivelLog = 'info' | 'warn' | 'error' | 'security';
export type CategoriaLog = 'PERIFERICOS' | 'API' | 'SEGURIDAD' | 'RENDIMIENTO' | 'EMULADOR' | 'SISTEMA';

export interface EntradaLog {
  id: number;
  fecha: string;
  nivel: NivelLog;
  categoria: CategoriaLog;
  mensaje: string;
  detalle?: string;
}

export interface MetricaRendimiento {
  operacion: string;
  categoria: CategoriaLog;
  ejecuciones: number;
  ultimoMs: number;
  promedioMs: number;
  maxMs: number;
}

export interface InfoEntorno {
  plataforma: string;
  esNativo: boolean;
  enLinea: boolean;
  userAgent: string;
  pantalla: string;
  webCryptoDisponible: boolean;
}

const MAX_LOGS = 150;

/**
 * Servicio central de depuración, telemetría y monitoreo de rendimiento.
 * Permite registrar eventos estructurados, medir latencias de periféricos/API/cifrado
 * e inspeccionar el estado del dispositivo o emulador.
 */
@Injectable({ providedIn: 'root' })
export class DiagnosticoService {
  private logs: EntradaLog[] = [];
  private metricas = new Map<string, MetricaRendimiento>();
  private secuencia = 1;

  registrar(nivel: NivelLog, categoria: CategoriaLog, mensaje: string, detalle?: string): void {
    const entrada: EntradaLog = {
      id: this.secuencia++,
      fecha: new Date().toISOString(),
      nivel,
      categoria,
      mensaje,
      detalle,
    };
    this.logs.unshift(entrada);
    if (this.logs.length > MAX_LOGS) {
      this.logs.pop();
    }
  }

  /** Mide el tiempo de ejecución (ms) de una operación asíncrona y guarda la métrica. */
  async medirOperacion<T>(
    operacion: string,
    categoria: CategoriaLog,
    fn: () => Promise<T>
  ): Promise<T> {
    const inicio = this.ahora();
    try {
      const resultado = await fn();
      const duracion = Math.max(0, Number((this.ahora() - inicio).toFixed(2)));
      this.registrarMetrica(operacion, categoria, duracion);
      return resultado;
    } catch (error) {
      const duracion = Math.max(0, Number((this.ahora() - inicio).toFixed(2)));
      this.registrarMetrica(operacion, categoria, duracion);
      const detalle = error instanceof Error ? error.message : String(error);
      this.registrar('error', categoria, `Error en ${operacion} (${duracion} ms)`, detalle);
      throw error;
    }
  }

  registrarMetrica(operacion: string, categoria: CategoriaLog, duracionMs: number): void {
    const actual = this.metricas.get(operacion);
    if (!actual) {
      this.metricas.set(operacion, {
        operacion,
        categoria,
        ejecuciones: 1,
        ultimoMs: duracionMs,
        promedioMs: duracionMs,
        maxMs: duracionMs,
      });
    } else {
      const total = actual.promedioMs * actual.ejecuciones + duracionMs;
      actual.ejecuciones += 1;
      actual.ultimoMs = duracionMs;
      actual.promedioMs = Number((total / actual.ejecuciones).toFixed(2));
      actual.maxMs = Math.max(actual.maxMs, duracionMs);
    }
  }

  obtenerLogs(filtroNivel?: NivelLog | 'todos'): EntradaLog[] {
    if (!filtroNivel || filtroNivel === 'todos') {
      return [...this.logs];
    }
    return this.logs.filter((l) => l.nivel === filtroNivel);
  }

  obtenerMetricas(): MetricaRendimiento[] {
    return Array.from(this.metricas.values());
  }

  obtenerInfoEntorno(): InfoEntorno {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    const win = typeof window !== 'undefined' ? window : undefined;
    return {
      plataforma: Capacitor.getPlatform(),
      esNativo: Capacitor.isNativePlatform(),
      enLinea: nav ? nav.onLine : true,
      userAgent: nav?.userAgent ?? 'desconocido',
      pantalla: win ? `${win.innerWidth} x ${win.innerHeight} px` : 'N/A',
      webCryptoDisponible: typeof crypto !== 'undefined' && !!crypto.subtle,
    };
  }

  limpiarLogs(): void {
    this.logs = [];
  }

  limpiarTodo(): void {
    this.logs = [];
    this.metricas.clear();
  }

  exportarReporteJson(): string {
    return JSON.stringify(
      {
        generadoEn: new Date().toISOString(),
        entorno: this.obtenerInfoEntorno(),
        metricas: this.obtenerMetricas(),
        logs: this.logs,
      },
      null,
      2
    );
  }

  private ahora(): number {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }
}

/**
 * Manejador global de errores de Angular para capturar excepciones no controladas
 * y registrarlas en el panel de diagnóstico sin romper la experiencia del usuario.
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private diagnostico = inject(DiagnosticoService);

  handleError(error: unknown): void {
    const mensaje = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : undefined;
    this.diagnostico.registrar('error', 'SISTEMA', `Excepción no controlada: ${mensaje}`, stack);
    console.error('[GlobalErrorHandler]', error);
  }
}
