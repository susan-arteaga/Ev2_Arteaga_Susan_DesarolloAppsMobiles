import { TestBed } from '@angular/core/testing';
import { CifradoService } from './cifrado.service';

describe('CifradoService (cifrado AES-256-GCM, PBKDF2 y sanitización XSS)', () => {
  let service: CifradoService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CifradoService);
  });

  it('debe cifrar y descifrar correctamente con AES-256-GCM', async () => {
    const secreto = 'Datos confidenciales de tarea + GPS (-33.45, -70.66)';
    const cifrado = await service.cifrar(secreto, 'ClaveMaestra2026!');

    expect(cifrado).not.toContain('confidenciales');
    expect(service.esPaqueteCifrado(cifrado)).toBe(true);

    const descifrado = await service.descifrar(cifrado, 'ClaveMaestra2026!');
    expect(descifrado).toBe(secreto);
  });

  it('debe generar ciphertexts distintos para el mismo texto plano (IV y salt únicos)', async () => {
    const c1 = await service.cifrar('Mismo texto', 'clave-segura');
    const c2 = await service.cifrar('Mismo texto', 'clave-segura');

    expect(c1).not.toBe(c2);
  });

  it('debe detectar manipulación (tampering) del ciphertext y rechazar el descifrado', async () => {
    const cifrado = await service.cifrar('Integridad crítica', 'clave-segura');
    const paquete = JSON.parse(cifrado) as { data: string };
    paquete.data = (paquete.data[0] === 'A' ? 'B' : 'A') + paquete.data.slice(1);

    await expect(service.descifrar(JSON.stringify(paquete), 'clave-segura')).rejects.toThrow(
      'integridad'
    );
  });

  it('debe rechazar el descifrado con una clave incorrecta', async () => {
    const cifrado = await service.cifrar('Secreto', 'clave-correcta');

    await expect(service.descifrar(cifrado, 'clave-equivocada')).rejects.toThrow('integridad');
  });

  it('debe generar hashes PBKDF2 distintos con salt aleatorio para la misma contraseña', async () => {
    const h1 = await service.hashPasswordPBKDF2('Segura2026!');
    const h2 = await service.hashPasswordPBKDF2('Segura2026!');

    expect(h1.startsWith('pbkdf2$100000$')).toBe(true);
    expect(h1).not.toBe(h2);
    expect(await service.verificarPasswordPBKDF2('Segura2026!', h1)).toBe(true);
    expect(await service.verificarPasswordPBKDF2('OtraClave2026!', h1)).toBe(false);
  });

  it('debe evaluar correctamente la fortaleza de contraseñas', () => {
    expect(service.evaluarFortalezaPassword('1234').valida).toBe(false);
    expect(service.evaluarFortalezaPassword('solo_minusculas1').valida).toBe(false);
    expect(service.evaluarFortalezaPassword('Segura2026').valida).toBe(true);
    expect(service.evaluarFortalezaPassword('Segura2026!').nivel).toBe('fuerte');
  });

  it('debe sanitizar payloads XSS y validar únicamente URLs seguras', () => {
    expect(service.sanitizarTexto('<script>alert(1)</script><b>Hola</b>')).toBe('Hola');
    expect(service.sanitizarTexto('javascript:alert(1) onclick=hack()')).not.toContain('javascript:');

    expect(service.validarUrlSegura('https://www.google.com/maps?q=1,2')).toBe(true);
    expect(service.validarUrlSegura('data:image/jpeg;base64,ABC123==')).toBe(true);
    expect(service.validarUrlSegura('javascript:alert(1)')).toBe(false);
    expect(service.validarUrlSegura('http://inseguro.local')).toBe(false);
  });
});
