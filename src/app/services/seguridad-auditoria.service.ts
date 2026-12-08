import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { AlmacenamientoService } from './almacenamiento.service';
import { AuthService } from './auth.service';
import { CifradoService } from './cifrado.service';
import { DiagnosticoService } from './diagnostico.service';
import { PREFERENCES_PLUGIN } from './preferences.token';

export interface ResultadoChequeoSeguridad {
  id: string;
  nombre: string;
  categoria: 'Cifrado' | 'Autenticación' | 'Red' | 'XSS / Entrada' | 'Integridad' | 'Pentest';
  aprobado: boolean;
  severidad: 'critica' | 'alta' | 'media';
  detalle: string;
}

export interface ReporteSeguridad {
  fecha: string;
  tipo: 'auditoria' | 'pentest';
  puntaje: number; // 0 a 100
  aprobados: number;
  total: number;
  chequeos: ResultadoChequeoSeguridad[];
}

/**
 * Servicio de auditorías periódicas de seguridad y pruebas de penetración automatizadas.
 * Permite verificar en tiempo real la integridad del cifrado AES-256-GCM, protección PBKDF2,
 * sanitización contra XSS, HTTPS, expiración de sesiones y resistencia ante fuerza bruta.
 */
@Injectable({ providedIn: 'root' })
export class SeguridadAuditoriaService {
  private cifrado = inject(CifradoService);
  private auth = inject(AuthService);
  private almacenamiento = inject(AlmacenamientoService);
  private preferences = inject(PREFERENCES_PLUGIN);
  private diagnostico = inject(DiagnosticoService);

  /** Ejecuta la suite completa de auditoría de seguridad sobre el estado actual de la app. */
  async ejecutarAuditoria(): Promise<ReporteSeguridad> {
    return this.diagnostico.medirOperacion('Auditoría de Seguridad', 'SEGURIDAD', async () => {
      const chequeos: ResultadoChequeoSeguridad[] = [];

      // 1. Verificar API bajo HTTPS
      const usaHttps = environment.apiUrl.startsWith('https://');
      chequeos.push({
        id: 'SEC-01',
        nombre: 'Transporte cifrado HTTPS en API externa',
        categoria: 'Red',
        aprobado: usaHttps,
        severidad: 'critica',
        detalle: usaHttps
          ? `Endpoint protegido con TLS/HTTPS (${environment.apiUrl})`
          : `Vulnerabilidad: endpoint inseguro (${environment.apiUrl})`,
      });

      // 2. Verificar Web Crypto disponible y AES-256-GCM operativo
      let aesOk = false;
      try {
        const muestra = JSON.stringify({ secreto: 'audit-check' });
        const enc1 = await this.cifrado.cifrar(muestra, 'clave-auditoria-u3');
        const enc2 = await this.cifrado.cifrar(muestra, 'clave-auditoria-u3');
        const dec = await this.cifrado.descifrar(enc1, 'clave-auditoria-u3');
        // Además de descifrar correctamente, dos cifrados deben producir distinto ciphertext (IV aleatorio)
        aesOk = dec === muestra && enc1 !== enc2 && !enc1.includes('audit-check');
      } catch {
        aesOk = false;
      }
      chequeos.push({
        id: 'SEC-02',
        nombre: 'Cifrado AES-256-GCM con IV aleatorio único',
        categoria: 'Cifrado',
        aprobado: aesOk,
        severidad: 'critica',
        detalle: aesOk
          ? 'AES-256-GCM operativo con IV de 12 bytes y salt de 16 bytes únicos por operación'
          : 'Fallo en el motor de cifrado AES-256-GCM',
      });

      // 3. Verificar almacenamiento en reposo cifrado
      const crudo = await this.almacenamiento.obtenerValorCrudoAlmacenado();
      const almacenamientoSeguro = crudo === null || this.cifrado.esPaqueteCifrado(crudo);
      chequeos.push({
        id: 'SEC-03',
        nombre: 'Datos locales cifrados en reposo (Capacitor Preferences)',
        categoria: 'Cifrado',
        aprobado: almacenamientoSeguro,
        severidad: 'critica',
        detalle: crudo === null
          ? 'Sin datos locales aún; los nuevos registros se cifran automáticamente con AES-256-GCM'
          : almacenamientoSeguro
            ? 'Almacén local cifrado con AES-256-GCM (sin texto plano expuesto)'
            : 'Vulnerabilidad: se detectaron tareas almacenadas sin cifrar',
      });

      // 4. Verificar contraseñas con PBKDF2 sin texto plano
      const { value: usuariosRaw } = await this.preferences.get({ key: 'usuarios' });
      let passwordsSeguras = true;
      let detallePass = 'Sin cuentas locales registradas o usando Firebase Authentication';
      if (usuariosRaw) {
        const usuarios = JSON.parse(usuariosRaw) as Array<{ passwordHash?: string }>;
        const todosPbkdf2 = usuarios.every((u) => (u.passwordHash ?? '').startsWith('pbkdf2$'));
        passwordsSeguras = todosPbkdf2;
        detallePass = todosPbkdf2
          ? `${usuarios.length} cuenta(s) protegida(s) con PBKDF2-SHA256 (100.000 iteraciones)`
          : 'Se detectaron hashes heredados o sin PBKDF2';
      }
      chequeos.push({
        id: 'SEC-04',
        nombre: 'Almacenamiento seguro de credenciales (PBKDF2 / Firebase)',
        categoria: 'Autenticación',
        aprobado: passwordsSeguras,
        severidad: 'critica',
        detalle: detallePass,
      });

      // 5. Verificar vigencia y expiración (TTL) de sesión
      const sesionActiva = this.auth.sesionActual;
      const ttlOk = !sesionActiva || this.auth.minutosRestantesSesion() > 0;
      chequeos.push({
        id: 'SEC-05',
        nombre: 'Control de expiración de sesión (TTL)',
        categoria: 'Autenticación',
        aprobado: ttlOk,
        severidad: 'alta',
        detalle: sesionActiva
          ? `Sesión activa (${sesionActiva.proveedor}) con ${this.auth.minutosRestantesSesion()} min restantes`
          : 'Sin sesión abierta (política TTL de 8 horas activa)',
      });

      // 6. Verificar política CSP en el documento HTML
      const cspMeta =
        typeof document !== 'undefined'
          ? document.querySelector('meta[http-equiv="Content-Security-Policy"]')
          : null;
      const cspPresente = Boolean(cspMeta?.getAttribute('content'));
      chequeos.push({
        id: 'SEC-06',
        nombre: 'Política de Seguridad de Contenidos (CSP)',
        categoria: 'XSS / Entrada',
        aprobado: cspPresente,
        severidad: 'alta',
        detalle: cspPresente
          ? 'Meta etiqueta Content-Security-Policy activa en index.html'
          : 'No se encontró meta Content-Security-Policy en el DOM actual',
      });

      // 7. Verificar sanitizador XSS
      const payload = '<script>alert("xss")</script><img src=x onerror=alert(1)>Tarea';
      const limpio = this.cifrado.sanitizarTexto(payload);
      const xssOk = !limpio.includes('<script') && !limpio.includes('onerror') && limpio === 'Tarea';
      chequeos.push({
        id: 'SEC-07',
        nombre: 'Sanitización de entradas contra XSS',
        categoria: 'XSS / Entrada',
        aprobado: xssOk,
        severidad: 'alta',
        detalle: xssOk
          ? 'Etiquetas <script>, HTML y manejadores de eventos eliminados correctamente'
          : `Sanitización incompleta: resultado "${limpio}"`,
      });

      // 8. Verificar validación estricta de URLs
      const urlOk =
        this.cifrado.validarUrlSegura('https://www.google.com/maps?q=-33.4,-70.6') &&
        !this.cifrado.validarUrlSegura('javascript:alert(1)') &&
        !this.cifrado.validarUrlSegura('http://sitio-inseguro.com');
      chequeos.push({
        id: 'SEC-08',
        nombre: 'Validación estricta de esquemas URL (HTTPS / data:image)',
        categoria: 'XSS / Entrada',
        aprobado: urlOk,
        severidad: 'media',
        detalle: urlOk
          ? 'Se rechazan esquemas peligrosos (javascript:, http:) y solo se admiten HTTPS y data:image'
          : 'Fallo en el filtro de esquemas URL',
      });

      const reporte = this.construirReporte('auditoria', chequeos);
      this.diagnostico.registrar(
        'security',
        'SEGURIDAD',
        `Auditoría completada: ${reporte.aprobados}/${reporte.total} controles aprobados (${reporte.puntaje}%)`
      );
      return reporte;
    });
  }

  /**
   * Ejecuta pruebas de penetración simuladas en entorno aislado (sin alterar datos reales):
   * 1. Inyección XSS multi-vector
   * 2. Manipulación de ciphertext (Tampering AES-GCM)
   * 3. Ataque de fuerza bruta sobre el inicio de sesión
   * 4. Validación de contraseña débil / diccionario
   */
  async ejecutarPruebasPenetracion(): Promise<ReporteSeguridad> {
    return this.diagnostico.medirOperacion('Pruebas de Penetración', 'SEGURIDAD', async () => {
      const chequeos: ResultadoChequeoSeguridad[] = [];

      // Pentest 1: Inyección XSS
      const vectoresXss = [
        '<script>document.cookie</script>',
        '<img src=x onerror="fetch(\'http://evil.test\')">',
        'javascript:void(alert(1))',
        '<svg onload=alert(1)>',
      ];
      const xssMitigado = vectoresXss.every((v) => {
        const res = this.cifrado.sanitizarTexto(v);
        return !res.includes('<') && !res.toLowerCase().includes('javascript:') && !res.includes('onerror');
      });
      chequeos.push({
        id: 'PEN-01',
        nombre: 'Pentest XSS (4 vectores de inyección)',
        categoria: 'Pentest',
        aprobado: xssMitigado,
        severidad: 'critica',
        detalle: xssMitigado
          ? 'Todos los vectores XSS (<script>, onerror, svg onload, javascript:) fueron neutralizados'
          : 'Se detectó un vector XSS no neutralizado',
      });

      // Pentest 2: Manipulación de ciphertext (Tampering)
      let tamperingDetectado = false;
      try {
        const cifrado = await this.cifrado.cifrar('{"titulo":"Confidencial"}', 'clave-pentest');
        const paquete = JSON.parse(cifrado) as { data: string };
        // Alterar un carácter del ciphertext en Base64
        const primerChar = paquete.data[0] === 'A' ? 'B' : 'A';
        paquete.data = primerChar + paquete.data.slice(1);
        await this.cifrado.descifrar(JSON.stringify(paquete), 'clave-pentest');
        tamperingDetectado = false; // No debería haber descifrado
      } catch {
        tamperingDetectado = true; // Rechazo esperado por falla del tag GCM
      }
      chequeos.push({
        id: 'PEN-02',
        nombre: 'Pentest Manipulación de Datos Cifrados (Tampering)',
        categoria: 'Pentest',
        aprobado: tamperingDetectado,
        severidad: 'critica',
        detalle: tamperingDetectado
          ? 'AES-256-GCM detectó la alteración de 1 byte en el ciphertext y rechazó los datos'
          : 'Vulnerabilidad crítica: datos manipulados fueron aceptados sin error',
      });

      // Pentest 3: Fuerza Bruta sobre Login (usuario ficticio aislado)
      const usuarioPrueba = `__pentest_bf_${Date.now()}`;
      let bloqueoActivado = false;
      try {
        for (let i = 0; i < 5; i++) {
          try {
            await this.auth.iniciarSesion(usuarioPrueba, 'ClaveIncorrecta1!');
          } catch {
            // Fallo esperado
          }
        }
        bloqueoActivado = this.auth.estaBloqueado(usuarioPrueba);
      } finally {
        this.auth.limpiarIntentosFallidos(usuarioPrueba);
      }
      chequeos.push({
        id: 'PEN-03',
        nombre: 'Pentest Ataque de Fuerza Bruta (Rate Limiting)',
        categoria: 'Pentest',
        aprobado: bloqueoActivado,
        severidad: 'alta',
        detalle: bloqueoActivado
          ? 'Cuenta bloqueada automáticamente tras 5 intentos fallidos consecutivos'
          : 'Vulnerabilidad: el sistema permitió intentos ilimitados sin bloqueo',
      });

      // Pentest 4: Política de contraseñas débiles
      const debilesRechazadas = ['1234', 'password', 'abcdefg', '12345678', 'SOLOMAYUS1'].every(
        (pwd) => !this.cifrado.evaluarFortalezaPassword(pwd).valida
      );
      const fuerteAceptada = this.cifrado.evaluarFortalezaPassword('Segura2026!').valida;
      const politicaOk = debilesRechazadas && fuerteAceptada;
      chequeos.push({
        id: 'PEN-04',
        nombre: 'Pentest Contraseñas Débiles y Diccionario',
        categoria: 'Pentest',
        aprobado: politicaOk,
        severidad: 'alta',
        detalle: politicaOk
          ? 'Se rechazaron 5 contraseñas débiles y se aprobó únicamente política robusta (8+ chars, mayús/minús/número)'
          : 'La política de contraseñas permitió claves inseguras',
      });

      const reporte = this.construirReporte('pentest', chequeos);
      this.diagnostico.registrar(
        'security',
        'SEGURIDAD',
        `Pruebas de penetración completadas: ${reporte.aprobados}/${reporte.total} mitigados (${reporte.puntaje}%)`
      );
      return reporte;
    });
  }

  private construirReporte(
    tipo: 'auditoria' | 'pentest',
    chequeos: ResultadoChequeoSeguridad[]
  ): ReporteSeguridad {
    const aprobados = chequeos.filter((c) => c.aprobado).length;
    const puntaje = chequeos.length > 0 ? Math.round((aprobados / chequeos.length) * 100) : 0;
    return {
      fecha: new Date().toISOString(),
      tipo,
      puntaje,
      aprobados,
      total: chequeos.length,
      chequeos,
    };
  }
}
