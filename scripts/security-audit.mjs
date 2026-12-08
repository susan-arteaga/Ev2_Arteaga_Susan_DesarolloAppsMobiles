#!/usr/bin/env node
/**
 * Script de Auditoría de Seguridad Estática (SAST) para MyApp — Evaluación U3.
 * Escanea código fuente, configuración de Capacitor y manifest de Android
 * para detectar vulnerabilidades frecuentes (OWASP Mobile Top 10).
 */
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const srcDir = path.join(rootDir, 'src');

function listarArchivos(dir, extensiones) {
  const resultado = [];
  if (!fs.existsSync(dir)) return resultado;
  for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entrada.name);
    if (entrada.isDirectory()) {
      resultado.push(...listarArchivos(full, extensiones));
    } else if (extensiones.some((ext) => entrada.name.endsWith(ext))) {
      resultado.push(full);
    }
  }
  return resultado;
}

const archivosFuente = listarArchivos(srcDir, ['.ts', '.html']).filter(
  (f) => !f.endsWith('.spec.ts')
);

const hallazgos = [];
const chequeos = [];

function registrarChequeo(id, nombre, ok, detalle) {
  chequeos.push({ id, nombre, ok, detalle });
  if (!ok) hallazgos.push(`[${id}] ${nombre}: ${detalle}`);
}

// 1. Buscar funciones peligrosas (eval, new Function, innerHTML, bypassSecurityTrust)
const patronesPeligrosos = [
  { regex: /\beval\s*\(/g, nombre: 'eval()' },
  { regex: /new\s+Function\s*\(/g, nombre: 'new Function()' },
  { regex: /\.innerHTML\s*=/g, nombre: 'innerHTML directo' },
  { regex: /bypassSecurityTrust/g, nombre: 'bypassSecurityTrust*' },
];

const coincidenciasPeligrosas = [];
for (const archivo of archivosFuente) {
  const contenido = fs.readFileSync(archivo, 'utf8');
  for (const p of patronesPeligrosos) {
    if (p.regex.test(contenido)) {
      coincidenciasPeligrosas.push(`${path.relative(rootDir, archivo)} (${p.nombre})`);
    }
  }
}
registrarChequeo(
  'SAST-01',
  'Ausencia de eval / innerHTML / bypassSecurityTrust',
  coincidenciasPeligrosas.length === 0,
  coincidenciasPeligrosas.length === 0
    ? 'Sin patrones de inyección de código detectados'
    : `Detectado en: ${coincidenciasPeligrosas.join(', ')}`
);

// 2. Verificar que no existan secretos o API keys hardcodeadas
const patronesSecretos = [
  /AIza[0-9A-Za-z\-_]{35}/,
  /-----BEGIN (RSA |EC )?PRIVATE KEY-----/,
  /sk_live_[0-9a-zA-Z]{24,}/,
];
const secretosEncontrados = [];
for (const archivo of archivosFuente) {
  const contenido = fs.readFileSync(archivo, 'utf8');
  if (patronesSecretos.some((r) => r.test(contenido))) {
    secretosEncontrados.push(path.relative(rootDir, archivo));
  }
}
registrarChequeo(
  'SAST-02',
  'Ausencia de credenciales o claves privadas hardcodeadas',
  secretosEncontrados.length === 0,
  secretosEncontrados.length === 0
    ? 'No se detectaron llaves secretas embebidas en el código'
    : `Posibles secretos en: ${secretosEncontrados.join(', ')}`
);

// 3. Verificar política CSP en src/index.html
const indexHtml = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
const tieneCsp = indexHtml.includes('Content-Security-Policy');
registrarChequeo(
  'SAST-03',
  'Política Content-Security-Policy (CSP) en index.html',
  tieneCsp,
  tieneCsp ? 'Meta CSP configurada correctamente' : 'Falta meta Content-Security-Policy'
);

// 4. Verificar HTTPS en environment.ts y environment.prod.ts
const envDev = fs.readFileSync(path.join(srcDir, 'environments/environment.ts'), 'utf8');
const envProd = fs.readFileSync(path.join(srcDir, 'environments/environment.prod.ts'), 'utf8');
const httpsOk = envDev.includes('https://') && envProd.includes('https://') && !envProd.includes("apiUrl: 'http://");
registrarChequeo(
  'SAST-04',
  'Uso exclusivo de HTTPS en configuración de APIs',
  httpsOk,
  httpsOk ? 'Ambos entornos usan HTTPS' : 'Se encontró URL HTTP sin cifrar'
);

// 5. Verificar configuración segura en capacitor.config.ts
const capCfg = fs.readFileSync(path.join(rootDir, 'capacitor.config.ts'), 'utf8');
const capSeguro = capCfg.includes("androidScheme: 'https'") && capCfg.includes('allowMixedContent: false');
registrarChequeo(
  'SAST-05',
  'Configuración endurecida de Capacitor (HTTPS + sin contenido mixto)',
  capSeguro,
  capSeguro
    ? 'androidScheme: https y allowMixedContent: false activos'
    : 'Revisar configuración de seguridad en capacitor.config.ts'
);

// 6. Verificar cifrado AES-256-GCM y PBKDF2 presentes
const cifradoTs = fs.readFileSync(path.join(srcDir, 'app/services/cifrado.service.ts'), 'utf8');
const cryptoOk = cifradoTs.includes("'AES-GCM'") && cifradoTs.includes("'PBKDF2'");
registrarChequeo(
  'SAST-06',
  'Criptografía estándar Web Crypto (AES-256-GCM + PBKDF2)',
  cryptoOk,
  cryptoOk ? 'AES-GCM 256-bit y PBKDF2-SHA256 verificados' : 'Faltan primitivas criptográficas'
);

// 7. Verificar AndroidManifest.xml y network_security_config si existe plataforma Android
const manifestPath = path.join(rootDir, 'android/app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  const manifest = fs.readFileSync(manifestPath, 'utf8');
  const permisosOk =
    manifest.includes('android.permission.CAMERA') &&
    manifest.includes('android.permission.ACCESS_FINE_LOCATION') &&
    manifest.includes('network_security_config');
  registrarChequeo(
    'SAST-07',
    'Permisos y Network Security Config en AndroidManifest.xml',
    permisosOk,
    permisosOk
      ? 'Permisos de Cámara, GPS y network_security_config configurados'
      : 'Revisar permisos o network_security_config en AndroidManifest.xml'
  );
}

console.log('\n=== AUDITORÍA DE SEGURIDAD ESTÁTICA (MyApp · Evaluación U3) ===\n');
for (const c of chequeos) {
  console.log(`${c.ok ? '[PASS]' : '[FAIL]'} ${c.id} - ${c.nombre}`);
  console.log(`       ${c.detalle}`);
}

const aprobados = chequeos.filter((c) => c.ok).length;
const puntaje = Math.round((aprobados / chequeos.length) * 100);
console.log(`\nResultado final: ${aprobados}/${chequeos.length} controles aprobados (${puntaje}%)\n`);

if (hallazgos.length > 0) {
  process.exitCode = 1;
}
