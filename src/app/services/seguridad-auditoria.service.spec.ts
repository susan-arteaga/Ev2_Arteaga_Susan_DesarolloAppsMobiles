import { TestBed } from '@angular/core/testing';
import { SeguridadAuditoriaService } from './seguridad-auditoria.service';
import { PREFERENCES_PLUGIN } from './preferences.token';
import { FIREBASE_AUTH_PROVIDER } from './firebase-auth.adapter';
import { crearPreferencesMock } from './testing.helpers';

describe('SeguridadAuditoriaService (auditoría automatizada y pruebas de penetración)', () => {
  let service: SeguridadAuditoriaService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PREFERENCES_PLUGIN, useValue: crearPreferencesMock() },
        {
          provide: FIREBASE_AUTH_PROVIDER,
          useValue: { habilitado: false, registrar: vi.fn(), iniciarSesion: vi.fn(), cerrarSesion: vi.fn() },
        },
      ],
    });
    service = TestBed.inject(SeguridadAuditoriaService);
  });

  it('debe ejecutar la auditoría de seguridad y aprobar controles críticos de cifrado, HTTPS y XSS', async () => {
    const reporte = await service.ejecutarAuditoria();

    expect(reporte.tipo).toBe('auditoria');
    expect(reporte.total).toBe(8);

    const httpsCheck = reporte.chequeos.find((c) => c.id === 'SEC-01');
    const aesCheck = reporte.chequeos.find((c) => c.id === 'SEC-02');
    const xssCheck = reporte.chequeos.find((c) => c.id === 'SEC-07');

    expect(httpsCheck?.aprobado).toBe(true);
    expect(aesCheck?.aprobado).toBe(true);
    expect(xssCheck?.aprobado).toBe(true);
  });

  it('debe ejecutar las 4 pruebas de penetración y mitigar todos los vectores al 100%', async () => {
    const reporte = await service.ejecutarPruebasPenetracion();

    expect(reporte.tipo).toBe('pentest');
    expect(reporte.total).toBe(4);
    expect(reporte.aprobados).toBe(4);
    expect(reporte.puntaje).toBe(100);
  });
});
