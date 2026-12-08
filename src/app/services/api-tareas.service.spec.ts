import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApiTareasService } from './api-tareas.service';
import { Tarea } from '../models/tarea.model';

describe('ApiTareasService (API externa, datos adicionales y sincronización en tiempo real)', () => {
  let service: ApiTareasService;
  let httpMock: HttpTestingController;
  const API = 'https://jsonplaceholder.typicode.com';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ApiTareasService);
    httpMock = TestBed.inject(HttpTestingController);
    service.simularConectividad(true);
  });

  afterEach(() => {
    service.detenerSincronizacionTiempoReal();
    httpMock.verify();
  });

  it('debe importar tareas y enriquecerlas con datos adicionales de los usuarios', async () => {
    const promesa = service.importarTareas(2);

    const reqTodos = httpMock.expectOne(`${API}/todos?_limit=2`);
    const reqUsers = httpMock.expectOne(`${API}/users`);
    expect(reqTodos.request.method).toBe('GET');
    expect(reqUsers.request.method).toBe('GET');

    reqTodos.flush([
      { userId: 1, id: 1, title: 'Tarea API 1', completed: false },
      { userId: 1, id: 2, title: 'Tarea API 2', completed: true },
    ]);
    reqUsers.flush([
      { id: 1, name: 'Leanne Graham', email: 'leanne@example.com', company: { name: 'Romaguera' } },
    ]);

    const tareas = await promesa;
    expect(tareas.length).toBe(2);
    expect(tareas[0].titulo).toBe('Tarea API 1');
    expect(tareas[0].origen).toBe('api');
    expect(tareas[0].datosAdicionales?.autorNombre).toBe('Leanne Graham');
    expect(tareas[0].datosAdicionales?.empresa).toBe('Romaguera');
    expect(tareas[1].descripcion).toContain('completada');
  });

  it('debe obtener datos adicionales para una tarea individual (autor y comentarios)', async () => {
    const promesa = service.obtenerDatosAdicionales(3);

    const reqUser = httpMock.expectOne(`${API}/users/3`);
    const reqComments = httpMock.expectOne(`${API}/posts/3/comments`);
    reqUser.flush({
      id: 3,
      name: 'Clementine Bauch',
      email: 'clementine@example.com',
      company: { name: 'Romaguera-Jacobson' },
    });
    reqComments.flush([{}, {}, {}, {}, {}]);

    const datos = await promesa;
    expect(datos.autorNombre).toBe('Clementine Bauch');
    expect(datos.comentariosCount).toBe(5);
    expect(datos.prioridad).toBe('alta');
  });

  it('debe enviar solo las tareas no sincronizadas', async () => {
    const tareas: Tarea[] = [
      {
        id: 1,
        titulo: 'A',
        descripcion: '',
        fechaCreacion: '',
        sincronizada: false,
        origen: 'local',
        ubicacion: { latitud: -33.4, longitud: -70.6 },
      },
      { id: 2, titulo: 'B', descripcion: '', fechaCreacion: '', sincronizada: true, origen: 'local' },
    ];

    const promesa = service.sincronizarTareas(tareas);

    const req = httpMock.expectOne(`${API}/todos`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.title).toBe('A');
    expect(req.request.body.latitude).toBe(-33.4);
    req.flush({ id: 201 });

    expect(await promesa).toBe(1);
    expect(tareas[0].sincronizada).toBe(true);
    expect(service.estadoSyncActual).toBe('sincronizado');
  });

  it('debe rechazar la sincronización cuando el dispositivo está offline', async () => {
    service.simularConectividad(false);

    await expect(service.sincronizarTareas([])).rejects.toThrow('Sin conexión');
    expect(service.estadoSyncActual).toBe('offline');
  });

  it('no debe hacer peticiones si todo está sincronizado', async () => {
    const enviadas = await service.sincronizarTareas([]);
    expect(enviadas).toBe(0);
    httpMock.expectNone(`${API}/todos`);
  });

  it('debe activar y detener la sincronización en tiempo real', () => {
    service.iniciarSincronizacionTiempoReal(() => [], undefined, 60000);
    expect(service.sincronizacionTiempoRealActiva).toBe(true);

    service.detenerSincronizacionTiempoReal();
    expect(service.sincronizacionTiempoRealActiva).toBe(false);
  });
});
