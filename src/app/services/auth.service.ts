import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { CifradoService } from './cifrado.service';
import { DiagnosticoService } from './diagnostico.service';
import { FIREBASE_AUTH_PROVIDER } from './firebase-auth.adapter';
import { PREFERENCES_PLUGIN } from './preferences.token';

// Usuario registrado localmente (la contraseña nunca se guarda en texto plano)
interface UsuarioLocal {
  nombre: string;
  passwordHash: string;
  algoritmo?: 'pbkdf2' | 'sha256-legacy';
  creadoEn?: string;
}

export interface SesionActiva {
  usuario: string;
  proveedor: 'firebase' | 'local-pbkdf2';
  token: string;
  creadaEn: string;
  expiraEn: string;
}

interface RegistroIntentosFallidos {
  intentos: number;
  bloqueadoHasta: number | null;
}

const CLAVE_USUARIOS = 'usuarios';
const CLAVE_SESION = 'sesion';
const MAX_INTENTOS_FALLIDOS = 5;
const DURACION_BLOQUEO_MS = 5 * 60 * 1000; // 5 minutos

/**
 * Sistema de autenticación híbrido y robusto (Evaluación U3):
 * - Modo Nube: Firebase Authentication (cuando environment.firebase está configurado).
 * - Modo Local Seguro: PBKDF2-SHA256 (100.000 iteraciones + salt aleatorio),
 *   política de contraseñas seguras, bloqueo por fuerza bruta y sesiones con expiración (TTL).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private preferences = inject(PREFERENCES_PLUGIN);
  private cifrado = inject(CifradoService);
  private firebaseAuth = inject(FIREBASE_AUTH_PROVIDER);
  private diagnostico = inject(DiagnosticoService);

  usuarioActual: string | null = null;
  sesionActual: SesionActiva | null = null;
  private sesionCargada = false;
  private intentosPorUsuario = new Map<string, RegistroIntentosFallidos>();

  get proveedorActivo(): 'firebase' | 'local-pbkdf2' {
    return this.firebaseAuth.habilitado ? 'firebase' : 'local-pbkdf2';
  }

  /** Clave derivada para cifrado AES-256-GCM del almacenamiento local de la sesión activa. */
  obtenerClaveCifrado(): string {
    const usuario = this.usuarioActual ?? 'invitado';
    const token = this.sesionActual?.token ?? 'local-session-fallback';
    return `myapp-u3::${usuario}::${token.slice(0, 32)}`;
  }

  /** Recupera y valida la sesión guardada (descarta sesiones expiradas automáticamente). */
  async cargarSesion(): Promise<string | null> {
    if (!this.sesionCargada) {
      const { value } = await this.preferences.get({ key: CLAVE_SESION });
      if (!value) {
        this.usuarioActual = null;
        this.sesionActual = null;
      } else {
        const sesion = this.parsearSesion(value);
        if (sesion && this.esSesionVigente(sesion)) {
          this.sesionActual = sesion;
          this.usuarioActual = sesion.usuario;
        } else {
          // Sesión expirada o corrupta -> se invalida por seguridad
          await this.preferences.remove({ key: CLAVE_SESION });
          this.usuarioActual = null;
          this.sesionActual = null;
          this.diagnostico.registrar('security', 'SEGURIDAD', 'Sesión expirada o inválida revocada automáticamente');
        }
      }
      this.sesionCargada = true;
    }
    return this.usuarioActual;
  }

  async estaAutenticado(): Promise<boolean> {
    const usuario = await this.cargarSesion();
    if (!usuario) return false;
    if (this.sesionActual && !this.esSesionVigente(this.sesionActual)) {
      await this.cerrarSesion();
      return false;
    }
    return true;
  }

  /** Valida si una cuenta está temporalmente bloqueada por intentos fallidos. */
  estaBloqueado(nombre: string): boolean {
    const usuario = this.normalizar(nombre);
    const registro = this.intentosPorUsuario.get(usuario);
    if (!registro || !registro.bloqueadoHasta) return false;
    if (Date.now() >= registro.bloqueadoHasta) {
      this.intentosPorUsuario.delete(usuario);
      return false;
    }
    return true;
  }

  /** Crea una cuenta nueva validando política de seguridad e inicia sesión. */
  async registrar(nombre: string, password: string): Promise<void> {
    const usuario = this.normalizar(nombre);
    if (usuario.length < 3) {
      throw new Error('El usuario debe tener al menos 3 caracteres');
    }

    const fortaleza = this.cifrado.evaluarFortalezaPassword(password);
    if (!fortaleza.valida) {
      throw new Error(`Contraseña débil: ${fortaleza.requisitosFaltantes.join(', ')}`);
    }

    if (this.firebaseAuth.habilitado) {
      const email = this.aEmailFirebase(usuario);
      const res = await this.diagnostico.medirOperacion('Firebase Registro', 'SEGURIDAD', () =>
        this.firebaseAuth.registrar(email, password)
      );
      await this.guardarSesion(usuario, 'firebase', res.token);
      this.diagnostico.registrar('security', 'SEGURIDAD', `Usuario registrado en Firebase Auth: ${usuario}`);
      return;
    }

    const usuarios = await this.obtenerUsuarios();
    if (usuarios.some((u) => u.nombre === usuario)) {
      throw new Error('Ese nombre de usuario ya existe');
    }

    const passwordHash = await this.diagnostico.medirOperacion('PBKDF2 Hash', 'SEGURIDAD', () =>
      this.cifrado.hashPasswordPBKDF2(password)
    );

    usuarios.push({
      nombre: usuario,
      passwordHash,
      algoritmo: 'pbkdf2',
      creadoEn: new Date().toISOString(),
    });
    await this.preferences.set({ key: CLAVE_USUARIOS, value: JSON.stringify(usuarios) });
    await this.guardarSesion(usuario, 'local-pbkdf2', this.cifrado.generarTokenSeguro());
    this.diagnostico.registrar('security', 'SEGURIDAD', `Usuario registrado localmente (PBKDF2): ${usuario}`);
  }

  /** Verifica credenciales con protección contra fuerza bruta y emite sesión con TTL. */
  async iniciarSesion(nombre: string, password: string): Promise<void> {
    const usuario = this.normalizar(nombre);

    if (this.estaBloqueado(usuario)) {
      this.diagnostico.registrar('security', 'SEGURIDAD', `Intento bloqueado por fuerza bruta: ${usuario}`);
      throw new Error('Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intenta en 5 minutos.');
    }

    if (this.firebaseAuth.habilitado) {
      try {
        const email = this.aEmailFirebase(usuario);
        const res = await this.diagnostico.medirOperacion('Firebase Login', 'SEGURIDAD', () =>
          this.firebaseAuth.iniciarSesion(email, password)
        );
        this.intentosPorUsuario.delete(usuario);
        await this.guardarSesion(usuario, 'firebase', res.token);
        this.diagnostico.registrar('security', 'SEGURIDAD', `Inicio de sesión Firebase exitoso: ${usuario}`);
        return;
      } catch {
        this.registrarIntentoFallido(usuario);
        throw new Error('Usuario o contraseña incorrectos');
      }
    }

    const usuarios = await this.obtenerUsuarios();
    const encontrado = usuarios.find((u) => u.nombre === usuario);
    if (!encontrado) {
      this.registrarIntentoFallido(usuario);
      throw new Error('Usuario o contraseña incorrectos');
    }

    let valido = false;
    if (encontrado.passwordHash.startsWith('pbkdf2$')) {
      valido = await this.diagnostico.medirOperacion('PBKDF2 Verify', 'SEGURIDAD', () =>
        this.cifrado.verificarPasswordPBKDF2(password, encontrado.passwordHash)
      );
    } else {
      // Compatibilidad con cuentas creadas en Unidad 2 (SHA-256), migrando a PBKDF2 tras verificar
      const hashLegacy = await this.hashLegacySha256(usuario, password);
      valido = encontrado.passwordHash === hashLegacy;
      if (valido) {
        encontrado.passwordHash = await this.cifrado.hashPasswordPBKDF2(password);
        encontrado.algoritmo = 'pbkdf2';
        await this.preferences.set({ key: CLAVE_USUARIOS, value: JSON.stringify(usuarios) });
        this.diagnostico.registrar('security', 'SEGURIDAD', `Hash de ${usuario} migrado de SHA-256 a PBKDF2`);
      }
    }

    if (!valido) {
      this.registrarIntentoFallido(usuario);
      throw new Error('Usuario o contraseña incorrectos');
    }

    this.intentosPorUsuario.delete(usuario);
    await this.guardarSesion(usuario, 'local-pbkdf2', this.cifrado.generarTokenSeguro());
    this.diagnostico.registrar('security', 'SEGURIDAD', `Inicio de sesión seguro exitoso: ${usuario}`);
  }

  async cerrarSesion(): Promise<void> {
    const usuarioPrevio = this.usuarioActual;
    if (this.firebaseAuth.habilitado) {
      await this.firebaseAuth.cerrarSesion();
    }
    await this.preferences.remove({ key: CLAVE_SESION });
    this.usuarioActual = null;
    this.sesionActual = null;
    if (usuarioPrevio) {
      this.diagnostico.registrar('security', 'SEGURIDAD', `Sesión cerrada: ${usuarioPrevio}`);
    }
  }

  /** Tiempo restante de la sesión actual en minutos (0 si no hay sesión). */
  minutosRestantesSesion(): number {
    if (!this.sesionActual) return 0;
    const diff = new Date(this.sesionActual.expiraEn).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / 60000));
  }

  /** Reinicia contadores de intentos fallidos (útil en pruebas o tras validación). */
  limpiarIntentosFallidos(nombre?: string): void {
    if (nombre) {
      this.intentosPorUsuario.delete(this.normalizar(nombre));
    } else {
      this.intentosPorUsuario.clear();
    }
  }

  // ===== Métodos privados =====

  private registrarIntentoFallido(usuario: string): void {
    const actual = this.intentosPorUsuario.get(usuario) ?? { intentos: 0, bloqueadoHasta: null };
    actual.intentos += 1;
    if (actual.intentos >= MAX_INTENTOS_FALLIDOS) {
      actual.bloqueadoHasta = Date.now() + DURACION_BLOQUEO_MS;
      this.diagnostico.registrar(
        'security',
        'SEGURIDAD',
        `Bloqueo activado para ${usuario} tras ${MAX_INTENTOS_FALLIDOS} intentos fallidos`
      );
    }
    this.intentosPorUsuario.set(usuario, actual);
  }

  private async obtenerUsuarios(): Promise<UsuarioLocal[]> {
    const { value } = await this.preferences.get({ key: CLAVE_USUARIOS });
    return value ? (JSON.parse(value) as UsuarioLocal[]) : [];
  }

  private async guardarSesion(
    usuario: string,
    proveedor: 'firebase' | 'local-pbkdf2',
    token: string
  ): Promise<void> {
    const ahora = Date.now();
    const sesion: SesionActiva = {
      usuario,
      proveedor,
      token,
      creadaEn: new Date(ahora).toISOString(),
      expiraEn: new Date(ahora + environment.sessionTtlMs).toISOString(),
    };
    await this.preferences.set({ key: CLAVE_SESION, value: JSON.stringify(sesion) });
    this.sesionActual = sesion;
    this.usuarioActual = usuario;
    this.sesionCargada = true;
  }

  private parsearSesion(valor: string): SesionActiva | null {
    try {
      const parsed = JSON.parse(valor) as Partial<SesionActiva>;
      if (parsed && typeof parsed.usuario === 'string' && typeof parsed.expiraEn === 'string') {
        return {
          usuario: parsed.usuario,
          proveedor: parsed.proveedor === 'firebase' ? 'firebase' : 'local-pbkdf2',
          token: parsed.token ?? this.cifrado.generarTokenSeguro(16),
          creadaEn: parsed.creadaEn ?? new Date().toISOString(),
          expiraEn: parsed.expiraEn,
        };
      }
    } catch {
      // Compatibilidad con sesión simple heredada de Unidad 2 (solo nombre de usuario)
      const limpio = this.normalizar(valor);
      if (limpio.length >= 3) {
        const ahora = Date.now();
        return {
          usuario: limpio,
          proveedor: 'local-pbkdf2',
          token: this.cifrado.generarTokenSeguro(16),
          creadaEn: new Date(ahora).toISOString(),
          expiraEn: new Date(ahora + environment.sessionTtlMs).toISOString(),
        };
      }
    }
    return null;
  }

  private esSesionVigente(sesion: SesionActiva): boolean {
    const expira = new Date(sesion.expiraEn).getTime();
    return Number.isFinite(expira) && expira > Date.now();
  }

  private normalizar(nombre: string): string {
    return this.cifrado.sanitizarTexto(nombre).toLowerCase();
  }

  private aEmailFirebase(usuario: string): string {
    return usuario.includes('@') ? usuario : `${usuario}@myapp.local`;
  }

  private async hashLegacySha256(usuario: string, password: string): Promise<string> {
    const datos = new TextEncoder().encode(`${usuario}:${password}`);
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
}
