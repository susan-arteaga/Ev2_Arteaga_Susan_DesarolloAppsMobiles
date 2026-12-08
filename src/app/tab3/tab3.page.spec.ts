import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Tab3Page } from './tab3.page';
import { PREFERENCES_PLUGIN } from '../services/preferences.token';
import { FIREBASE_AUTH_PROVIDER } from '../services/firebase-auth.adapter';
import { crearPreferencesMock } from '../services/testing.helpers';

describe('Tab3Page (panel de seguridad, auditoría y pruebas de penetración)', () => {
  let component: Tab3Page;
  let fixture: ComponentFixture<Tab3Page>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PREFERENCES_PLUGIN, useValue: crearPreferencesMock() },
        {
          provide: FIREBASE_AUTH_PROVIDER,
          useValue: { habilitado: false, registrar: vi.fn(), iniciarSesion: vi.fn(), cerrarSesion: vi.fn() },
        },
      ],
    });
    fixture = TestBed.createComponent(Tab3Page);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe crearse la página de seguridad', () => {
    expect(component).toBeTruthy();
  });

  it('debe ejecutar la auditoría de seguridad y mostrar el reporte', async () => {
    await component.ejecutarAuditoria();

    expect(component.reporteAuditoria).toBeTruthy();
    expect(component.reporteAuditoria?.total).toBe(8);
  });

  it('debe ejecutar las pruebas de penetración y obtener 100% de mitigación', async () => {
    await component.ejecutarPentest();

    expect(component.reportePentest).toBeTruthy();
    expect(component.reportePentest?.puntaje).toBe(100);
  });
});
