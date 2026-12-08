import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { FIREBASE_AUTH_PROVIDER } from './firebase-auth.adapter';
import { PREFERENCES_PLUGIN } from './preferences.token';
import { crearPreferencesMock } from './testing.helpers';

describe('AuthService (autenticación robusta: PBKDF2, Firebase, fuerza bruta y TTL)', () => {
  let service: AuthService;
  let preferencesMock: ReturnType<typeof crearPreferencesMock>;
  let firebaseMock: {
    habilitado: boolean;
    registrar: ReturnType<typeof vi.fn>;
    iniciarSesion: ReturnType<typeof vi.fn>;
    cerrarSesion: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    preferencesMock = crearPreferencesMock();
    firebaseMock = {
      habilitado: false,
      registrar: vi.fn(),
      iniciarSesion: vi.fn(),
      cerrarSesion: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: PREFERENCES_PLUGIN, useValue: preferencesMock },
        { provide: FIREBASE_AUTH_PROVIDER, useValue: firebaseMock },
      ],
    });
    service = TestBed.inject(AuthService);
  });

  it('debe registrar un usuario con contraseña robusta e iniciar sesión automáticamente', async () => {
    await service.registrar('Ana', 'Segura2026!');

    expect(service.usuarioActual).toBe('ana');
    expect(await service.estaAutenticado()).toBe(true);
    expect(service.minutosRestantesSesion()).toBeGreaterThan(0);
  });

  it('debe almacenar el hash PBKDF2 y nunca guardar la contraseña en texto plano', async () => {
    await service.registrar('ana', 'Secreta2026!');

    expect(preferencesMock.datos['usuarios']).not.toContain('Secreta2026!');
    expect(preferencesMock.datos['usuarios']).toContain('pbkdf2$100000$');
  });

  it('no debe permitir registrar un usuario repetido', async () => {
    await service.registrar('ana', 'Segura2026!');

    await expect(service.registrar('ANA', 'OtraClave2026!')).rejects.toThrow('ya existe');
  });

  it('debe validar el largo mínimo del usuario y la política de contraseña segura', async () => {
    await expect(service.registrar('ab', 'Segura2026!')).rejects.toThrow('usuario');
    await expect(service.registrar('ana', '1234')).rejects.toThrow('Contraseña débil');
    await expect(service.registrar('ana', 'sinmayusculas1')).rejects.toThrow('Contraseña débil');
  });

  it('debe iniciar sesión con las credenciales correctas', async () => {
    await service.registrar('ana', 'Segura2026!');
    await service.cerrarSesion();

    await service.iniciarSesion('ana', 'Segura2026!');

    expect(service.usuarioActual).toBe('ana');
  });

  it('debe rechazar contraseña incorrecta y bloquear tras 5 intentos fallidos (fuerza bruta)', async () => {
    await service.registrar('ana', 'Segura2026!');
    await service.cerrarSesion();

    for (let i = 0; i < 5; i++) {
      await expect(service.iniciarSesion('ana', 'MalaClave1!')).rejects.toThrow('incorrectos');
    }

    expect(service.estaBloqueado('ana')).toBe(true);
    await expect(service.iniciarSesion('ana', 'Segura2026!')).rejects.toThrow('bloqueada');
  });

  it('debe rechazar un usuario que no existe', async () => {
    await expect(service.iniciarSesion('nadie', 'Segura2026!')).rejects.toThrow('incorrectos');
  });

  it('debe cerrar la sesión y eliminar el token', async () => {
    await service.registrar('ana', 'Segura2026!');

    await service.cerrarSesion();

    expect(service.usuarioActual).toBeNull();
    expect(preferencesMock.datos['sesion']).toBeUndefined();
  });

  it('debe revocar automáticamente una sesión expirada al reabrir la app', async () => {
    preferencesMock.datos['sesion'] = JSON.stringify({
      usuario: 'ana',
      proveedor: 'local-pbkdf2',
      token: 'tok-expirado',
      creadaEn: '2020-01-01T00:00:00.000Z',
      expiraEn: '2020-01-01T08:00:00.000Z',
    });

    expect(await service.cargarSesion()).toBeNull();
    expect(await service.estaAutenticado()).toBe(false);
    expect(preferencesMock.datos['sesion']).toBeUndefined();
  });

  it('debe delegar registro e inicio de sesión a Firebase Authentication cuando está habilitado', async () => {
    firebaseMock.habilitado = true;
    firebaseMock.registrar.mockResolvedValue({
      uid: 'uid-123',
      email: 'susie@myapp.local',
      token: 'firebase-jwt-token',
    });

    await service.registrar('susie', 'Segura2026!');

    expect(service.proveedorActivo).toBe('firebase');
    expect(firebaseMock.registrar).toHaveBeenCalledWith('susie@myapp.local', 'Segura2026!');
    expect(service.sesionActual?.proveedor).toBe('firebase');
    expect(service.usuarioActual).toBe('susie');
  });
});
