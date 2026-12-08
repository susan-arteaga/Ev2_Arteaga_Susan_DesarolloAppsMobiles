import { Injectable } from '@angular/core';

export interface PaqueteCifrado {
  v: number;
  alg: 'AES-256-GCM';
  iv: string;    // Base64 (12 bytes)
  salt: string;  // Base64 (16 bytes)
  data: string;  // Base64 (ciphertext + GCM auth tag)
}

export interface FortalezaPassword {
  valida: boolean;
  puntaje: number; // 0 a 4
  nivel: 'muy-debil' | 'debil' | 'media' | 'fuerte';
  requisitosFaltantes: string[];
}

const PBKDF2_ITERACIONES_CLAVE = 100_000;
const PBKDF2_ITERACIONES_HASH = 100_000;

/**
 * Servicio criptográfico y de sanitización basado en Web Crypto API.
 * - Cifrado autenticado AES-256-GCM con IV y salt aleatorios por operación.
 * - Derivación segura de contraseñas PBKDF2-SHA256 con comparación en tiempo constante.
 * - Sanitización anti-XSS y validación estricta de URLs.
 */
@Injectable({ providedIn: 'root' })
export class CifradoService {
  private readonly encoder = new TextEncoder();
  private readonly decoder = new TextDecoder();

  /** Cifra un texto plano usando AES-256-GCM con clave derivada por PBKDF2. */
  async cifrar(textoPlano: string, claveSecreta: string): Promise<string> {
    if (!claveSecreta) {
      throw new Error('Se requiere una clave secreta para cifrar');
    }

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const clave = await this.derivarClaveAes(claveSecreta, salt);

    const cifrado = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      clave,
      this.encoder.encode(textoPlano)
    );

    const paquete: PaqueteCifrado = {
      v: 1,
      alg: 'AES-256-GCM',
      iv: this.bytesABase64(iv),
      salt: this.bytesABase64(salt),
      data: this.bytesABase64(new Uint8Array(cifrado)),
    };

    return JSON.stringify(paquete);
  }

  /**
   * Descifra un paquete AES-256-GCM y verifica automáticamente su integridad (tag GCM).
   * Lanza error si los datos fueron manipulados o la clave no corresponde.
   */
  async descifrar(paqueteSerializado: string, claveSecreta: string): Promise<string> {
    let paquete: PaqueteCifrado;
    try {
      paquete = JSON.parse(paqueteSerializado) as PaqueteCifrado;
    } catch {
      throw new Error('Formato de paquete cifrado inválido');
    }

    if (paquete.alg !== 'AES-256-GCM' || !paquete.iv || !paquete.salt || !paquete.data) {
      throw new Error('Estructura de paquete cifrado incompleta o no soportada');
    }

    const salt = this.base64ABytes(paquete.salt);
    const iv = this.base64ABytes(paquete.iv);
    const data = this.base64ABytes(paquete.data);
    const clave = await this.derivarClaveAes(claveSecreta, salt);

    try {
      const descifrado = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: this.aArrayBuffer(iv) },
        clave,
        this.aArrayBuffer(data)
      );
      return this.decoder.decode(descifrado);
    } catch {
      throw new Error('Error de integridad: los datos cifrados fueron alterados o la clave es incorrecta');
    }
  }

  /** Indica si una cadena tiene el formato de paquete cifrado AES-256-GCM. */
  esPaqueteCifrado(valor: string): boolean {
    try {
      const parsed = JSON.parse(valor) as Partial<PaqueteCifrado>;
      return parsed.alg === 'AES-256-GCM' && typeof parsed.data === 'string' && typeof parsed.iv === 'string';
    } catch {
      return false;
    }
  }

  /** Genera un hash seguro PBKDF2-SHA256 con salt aleatorio de 16 bytes. */
  async hashPasswordPBKDF2(password: string, saltHex?: string): Promise<string> {
    const salt = saltHex ? this.hexABytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
    const material = await crypto.subtle.importKey(
      'raw',
      this.encoder.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const bits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: this.aArrayBuffer(salt),
        iterations: PBKDF2_ITERACIONES_HASH,
        hash: 'SHA-256',
      },
      material,
      256
    );

    return `pbkdf2$${PBKDF2_ITERACIONES_HASH}$${this.bytesAHex(salt)}$${this.bytesAHex(new Uint8Array(bits))}`;
  }

  /** Verifica una contraseña contra un hash PBKDF2 usando comparación en tiempo constante. */
  async verificarPasswordPBKDF2(password: string, hashAlmacenado: string): Promise<boolean> {
    const partes = hashAlmacenado.split('$');
    if (partes.length !== 4 || partes[0] !== 'pbkdf2') {
      return false;
    }
    const saltHex = partes[2];
    const hashCalculado = await this.hashPasswordPBKDF2(password, saltHex);
    return this.comparacionTiempoConstante(hashCalculado, hashAlmacenado);
  }

  /** Genera un token aleatorio criptográficamente seguro (hexadecimal). */
  generarTokenSeguro(bytes = 32): string {
    const aleatorio = crypto.getRandomValues(new Uint8Array(bytes));
    return this.bytesAHex(aleatorio);
  }

  /**
   * Evalúa la fortaleza de una contraseña según buenas prácticas OWASP.
   * Requisitos: mínimo 8 caracteres, al menos una mayúscula, una minúscula y un número.
   */
  evaluarFortalezaPassword(password: string): FortalezaPassword {
    const faltantes: string[] = [];
    let puntaje = 0;

    if (password.length >= 8) puntaje++;
    else faltantes.push('Al menos 8 caracteres');

    if (/[A-Z]/.test(password)) puntaje++;
    else faltantes.push('Al menos una letra mayúscula');

    if (/[a-z]/.test(password) && /\d/.test(password)) puntaje++;
    else faltantes.push('Letras minúsculas y al menos un número');

    if (/[^A-Za-z0-9]/.test(password)) puntaje++;

    const nivel: FortalezaPassword['nivel'] =
      puntaje <= 1 ? 'muy-debil' : puntaje === 2 ? 'debil' : puntaje === 3 ? 'media' : 'fuerte';

    return {
      valida: faltantes.length === 0,
      puntaje,
      nivel,
      requisitosFaltantes: faltantes,
    };
  }

  /**
   * Sanitiza texto de entrada para prevenir ataques XSS (inyección de scripts y etiquetas HTML).
   */
  sanitizarTexto(texto: string): string {
    if (!texto) return '';
    return texto
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<[^>]*>/g, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/on\w+\s*=/gi, '')
      .trim();
  }

  /** Valida que una URL sea HTTPS o una imagen base64 segura (data:image/). */
  validarUrlSegura(url: string): boolean {
    if (!url) return false;
    const limpia = url.trim();
    if (/^https:\/\/[^\s]+$/i.test(limpia)) return true;
    if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(limpia)) return true;
    return false;
  }

  // ===== Utilidades privadas =====

  private async derivarClaveAes(claveSecreta: string, salt: Uint8Array): Promise<CryptoKey> {
    const material = await crypto.subtle.importKey(
      'raw',
      this.encoder.encode(claveSecreta),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: this.aArrayBuffer(salt),
        iterations: PBKDF2_ITERACIONES_CLAVE,
        hash: 'SHA-256',
      },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  private comparacionTiempoConstante(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  private aArrayBuffer(bytes: Uint8Array): ArrayBuffer {
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  }

  private bytesABase64(bytes: Uint8Array): string {
    let binario = '';
    for (const byte of bytes) {
      binario += String.fromCharCode(byte);
    }
    return btoa(binario);
  }

  private base64ABytes(base64: string): Uint8Array {
    const binario = atob(base64);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) {
      bytes[i] = binario.charCodeAt(i);
    }
    return bytes;
  }

  private bytesAHex(bytes: Uint8Array): string {
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  private hexABytes(hex: string): Uint8Array {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }
}
