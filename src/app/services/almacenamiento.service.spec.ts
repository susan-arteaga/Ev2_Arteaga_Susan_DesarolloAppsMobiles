import { TestBed } from '@angular/core/testing';
import { AlmacenamientoService } from './almacenamiento.service';
import { AuthService } from './auth.service';
import { PREFERENCES_PLUGIN } from './preferences.token';
import { Tarea } from '../models/tarea.model';

function crearPreferencesMock() {
  const datos: Record<string, string> = {};
  return {
    datos,
    get: vi.fn(async ({ key }: { key: string }) => ({ value: datos[key] ?? null })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { datos[key] = value; }),
    remove: vi.fn(async ({ key }: { key: string }) => { delete datos[key]; }),
  };
}

describe('AlmacenamientoService (cifrado AES-256-GCM y aislamiento por usuario)', () => {
  let service: AlmacenamientoService;
  let preferencesMock: ReturnType<typeof crearPreferencesMock>;
  const authMock = { usuarioActual: 'ana' as string | null };

  const tarea = (titulo: string): Tarea => ({
    id: 1,
    titulo,
    descripcion: 'Detalle confidencial',
    fechaCreacion: '',
    sincronizada: false,
    origen: 'local',
  });

  beforeEach(() => {
    authMock.usuarioActual = 'ana';
    preferencesMock = crearPreferencesMock();
    TestBed.configureTestingModule({
      providers: [
        { provide: PREFERENCES_PLUGIN, useValue: preferencesMock },
        { provide: AuthService, useValue: authMock },
      ],
    });
    service = TestBed.inject(AlmacenamientoService);
  });

  it('debe cifrar las tareas con AES-256-GCM en Preferences y descifrarlas al cargar', async () => {
    await service.guardarTareas([tarea('Tarea secreta de Ana')]);

    // El almacenamiento crudo NO debe contener texto plano
    const crudo = preferencesMock.datos['tareas_ana'];
    expect(crudo).toBeTruthy();
    expect(crudo).not.toContain('Tarea secreta de Ana');
    expect(crudo).toContain('AES-256-GCM');

    const tareas = await service.cargarTareas();
    expect(tareas.length).toBe(1);
    expect(tareas[0].titulo).toBe('Tarea secreta de Ana');
    expect(service.ultimoEstadoIntegridad).toBe('ok');
  });

  it('debe sanitizar contenido XSS antes de guardar', async () => {
    await service.guardarTareas([tarea('<script>alert(1)</script>Comprar pan')]);

    const tareas = await service.cargarTareas();
    expect(tareas[0].titulo).toBe('Comprar pan');
  });

  it('debe detectar manipulación del almacén cifrado (tampering)', async () => {
    await service.guardarTareas([tarea('Original')]);
    const paquete = JSON.parse(preferencesMock.datos['tareas_ana']) as { data: string };
    paquete.data = (paquete.data[0] === 'A' ? 'B' : 'A') + paquete.data.slice(1);
    preferencesMock.datos['tareas_ana'] = JSON.stringify(paquete);

    await expect(service.cargarTareas()).rejects.toThrow('integridad');
    expect(service.ultimoEstadoIntegridad).toBe('error-integridad');
  });

  it('cada usuario debe ver solo sus propias tareas cifradas', async () => {
    await service.guardarTareas([tarea('Tarea de Ana')]);

    authMock.usuarioActual = 'pedro';
    expect(await service.cargarTareas()).toEqual([]);

    await service.guardarTareas([tarea('Tarea de Pedro')]);
    authMock.usuarioActual = 'ana';
    expect((await service.cargarTareas())[0].titulo).toBe('Tarea de Ana');
  });
});
