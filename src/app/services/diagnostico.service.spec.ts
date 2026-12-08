import { TestBed } from '@angular/core/testing';
import { DiagnosticoService, GlobalErrorHandler } from './diagnostico.service';

describe('DiagnosticoService (depuración y métricas de rendimiento)', () => {
  let service: DiagnosticoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DiagnosticoService, GlobalErrorHandler],
    });
    service = TestBed.inject(DiagnosticoService);
    service.limpiarTodo();
  });

  it('debe registrar logs estructurados y filtrar por nivel', () => {
    service.registrar('info', 'API', 'Petición completada');
    service.registrar('security', 'SEGURIDAD', 'Auditoría ejecutada');
    service.registrar('error', 'PERIFERICOS', 'GPS sin señal');

    expect(service.obtenerLogs('todos').length).toBe(3);
    expect(service.obtenerLogs('security').length).toBe(1);
    expect(service.obtenerLogs('error')[0].mensaje).toContain('GPS');
  });

  it('debe medir el rendimiento de operaciones asíncronas y calcular promedio y máximo', async () => {
    const res = await service.medirOperacion('Prueba Sync', 'API', async () => 'ok');
    expect(res).toBe('ok');

    service.registrarMetrica('Prueba Sync', 'API', 20);
    const metricas = service.obtenerMetricas();
    expect(metricas.length).toBe(1);
    expect(metricas[0].ejecuciones).toBe(2);
    expect(metricas[0].maxMs).toBeGreaterThanOrEqual(20);
  });

  it('debe capturar errores no controlados mediante GlobalErrorHandler', () => {
    const spyConsole = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const handler = TestBed.inject(GlobalErrorHandler);

    handler.handleError(new Error('Fallo simulado en emulador'));

    const errores = service.obtenerLogs('error');
    expect(errores.length).toBe(1);
    expect(errores[0].mensaje).toContain('Fallo simulado en emulador');
    spyConsole.mockRestore();
  });

  it('debe exportar el reporte completo en formato JSON válido', () => {
    service.registrar('info', 'EMULADOR', 'Entorno iniciado');
    const json = service.exportarReporteJson();
    const parsed = JSON.parse(json) as { entorno: { plataforma: string }; logs: unknown[] };

    expect(parsed.entorno.plataforma).toBeTruthy();
    expect(parsed.logs.length).toBe(1);
  });
});
