import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NavController } from '@ionic/angular';
import { LoginPage } from './login.page';
import { AuthService } from '../services/auth.service';

describe('LoginPage', () => {
  let component: LoginPage;
  let fixture: ComponentFixture<LoginPage>;

  const authMock = {
    proveedorActivo: 'local-pbkdf2' as const,
    registrar: vi.fn(),
    iniciarSesion: vi.fn(),
  };
  const navMock = { navigateRoot: vi.fn().mockResolvedValue(true) };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authMock },
        { provide: NavController, useValue: navMock },
      ],
    });
    fixture = TestBed.createComponent(LoginPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe crearse la página y mostrar el proveedor de seguridad activo', () => {
    expect(component).toBeTruthy();
    expect(component.etiquetaProveedor).toContain('PBKDF2');
  });

  it('debe iniciar sesión y redirigir a las tareas', async () => {
    authMock.iniciarSesion.mockResolvedValue(undefined);
    component.usuario = 'ana';
    component.password = 'Segura2026!';

    await component.enviar();

    expect(authMock.iniciarSesion).toHaveBeenCalledWith('ana', 'Segura2026!');
    expect(navMock.navigateRoot).toHaveBeenCalledWith('/tabs/tab1');
  });

  it('debe mostrar un error si las credenciales son incorrectas', async () => {
    authMock.iniciarSesion.mockRejectedValue(new Error('Usuario o contraseña incorrectos'));
    component.usuario = 'ana';
    component.password = 'mala';

    await component.enviar();

    expect(component.error).toBe('Usuario o contraseña incorrectos');
    expect(navMock.navigateRoot).not.toHaveBeenCalled();
  });

  it('debe validar que las contraseñas coincidan al registrarse y evaluar fortaleza', async () => {
    component.cambiarModo();
    component.usuario = 'ana';
    component.password = 'Segura2026!';
    component.confirmarPassword = 'OtraPassword1!';

    expect(component.fortaleza.nivel).toBe('fuerte');

    await component.enviar();

    expect(component.error).toBe('Las contraseñas no coinciden');
    expect(authMock.registrar).not.toHaveBeenCalled();
  });
});
