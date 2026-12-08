# Documentación del Proyecto — Evaluación Unidad 3: MyApp (ToDo List Segura con Ionic, Capacitor, APIs y Pruebas en Emuladores)

**Institución:** Instituto Profesional San Sebastián  
**Asignatura:** Desarrollo de aplicaciones móviles  
**Estudiante:** Susan Arteaga M  
**Instructor:** Vicente Zapata  
**Evaluación:** Evaluación Sumativa Unidad N.º 3 (Producto)  

---

## 1. Descripción del Proyecto (Evaluación Unidad 3)

En esta tercera etapa se evolucionó la aplicación móvil **MyApp (ToDo List)** construida con **Ionic 9, Angular 22 y Capacitor 8**, consolidando la interacción con periféricos (cámara y GPS) e incorporando **medidas de seguridad robustas**, **autenticación híbrida (Firebase Authentication + respaldo local PBKDF2)**, **cifrado autenticado AES-256-GCM en reposo**, **comunicación avanzada con APIs externas** (sincronización automática en tiempo real y enriquecimiento de metadatos), **herramientas integradas de depuración y rendimiento**, **configuración nativa para emuladores Android/iOS**, **auditorías de seguridad con pruebas de penetración** y **pruebas automatizadas con Vitest y Appium**.

---

## 2. Matriz de Cumplimiento de Requisitos (Evaluación U3 y Rúbrica)

| Área / Indicador | Requisito Implementado | Evidencia en el Proyecto | Estado |
|---|---|---|---|
| **Periféricos** | Captura de fotos con cámara/galería y adjunto a tareas | `CamaraService` (`@capacitor/camera`) + compresión canvas + validación `data:image/` | ✅ Cumplido |
| **Periféricos** | Registro automático de coordenadas GPS y enlace a Google Maps | `UbicacionService` (`@capacitor/geolocation`) + validación geográfica `[-90,90]` / `[-180,180]` | ✅ Cumplido |
| **APIs Externas** | Sincronización en tiempo real + modo offline y reconexión automática | `ApiTareasService` (`iniciarSincronizacionTiempoReal`, eventos `online`/`offline`, `POST /todos`) | ✅ Cumplido |
| **APIs Externas** | Importación y obtención de datos adicionales para cada tarea | `GET /todos` + `GET /users` (sin N+1) y `obtenerDatosAdicionales` (`/users/{id}`, `/posts/{id}/comments`) | ✅ Cumplido |
| **Seguridad: Autenticación** | Sistema de autenticación robusto (Firebase Auth + modo local seguro) | `FirebaseAuthAdapter` (`firebase/auth`) + `AuthService` (PBKDF2 100k iter., bloqueo fuerza bruta 5 intentos, sesiones con TTL de 8 h) | ✅ Cumplido |
| **Seguridad: Protección de Datos** | Cifrado de datos sensibles, sanitización XSS y endurecimiento CSP/Android | `CifradoService` (**AES-256-GCM** con IV y salt únicos), `AlmacenamientoService`, CSP en `index.html`, `network_security_config.xml` | ✅ Cumplido |
| **Seguridad: Auditorías y Pentest** | Auditorías periódicas y pruebas de penetración automatizadas | `SeguridadAuditoriaService`, pestaña **Seguridad** (`Tab3Page`) y script SAST `scripts/security-audit.mjs` (7/7 = 100 %) | ✅ Cumplido |
| **Rúbrica 1: Emuladores (30 pts)** | Configuración multiplataforma y escenarios de uso | Plataforma nativa `android/` (Capacitor), `AndroidManifest.xml`, `capacitor.config.ts` y perfiles multi-emulador en `e2e/appium/wdio.conf.ts` | ✅ Cumplido |
| **Rúbrica 2: Depuración (40 pts)** | Técnicas de depuración, captura de errores y optimización de rendimiento | `DiagnosticoService`, `GlobalErrorHandler`, pestaña **Diagnóstico** (`Tab2Page`), `webContentsDebuggingEnabled`, control flow `@if`/`@for` | ✅ Cumplido |
| **Rúbrica 3: Pruebas Automatizadas (30 pts)** | Suites automatizadas unitarias, integración, seguridad y E2E en emuladores | **15 archivos / 62 pruebas Vitest aprobadas (100 %)** + suite E2E **Appium + WebdriverIO** (`e2e/appium/tareas.e2e.ts`) | ✅ Cumplido |

---

## 3. Tecnologías y Herramientas Utilizadas

| Tecnología / Plugin | Versión | Propósito |
|---|---|---|
| **Node.js / npm** | v24.16.0 / 12.2.1 | Entorno de ejecución y gestión de dependencias |
| **Ionic CLI / `@ionic/angular`** | 7.2.1 / 9.0.0 | Interfaz móvil multiplataforma (Standalone Components) |
| **Angular** | 22.2.3 | Framework frontend, `HttpClient`, Router Guards, Control Flow `@if`/`@for`, `ErrorHandler` |
| **Capacitor Core / CLI / Android** | 8.5.3 | Puente nativo, proyecto Android Gradle y depuración WebView |
| **`@capacitor/camera`** | 8.2.6 | Captura de imágenes y galería en formato `DataUrl` |
| **`@capacitor/geolocation`** | 8.2.4 | Obtención de coordenadas GPS de alta precisión |
| **`@capacitor/preferences`** | 8.0.1 | Almacenamiento local offline persistente (cifrado con AES-256-GCM) |
| **`firebase`** | SDK modular v12+ | Integración con Firebase Authentication (`firebase/auth`) |
| **Web Crypto API** | Estándar W3C | Cifrado autenticado **AES-256-GCM** y derivación de contraseñas **PBKDF2-SHA256** |
| **Vitest** | 5.0.5 | Pruebas automatizadas unitarias, integración de periféricos, API y seguridad |
| **Appium + WebdriverIO** | UiAutomator2 / XCUITest | Pruebas automatizadas E2E multiplataforma en emuladores Android e iOS |

---

## 4. Estructura del Proyecto

```text
myApp/
├── android/                                     ← Proyecto nativo Android (Capacitor)
│   └── app/src/main/
│       ├── AndroidManifest.xml                  ← Permisos mínimos (Cámara, GPS, Red) + allowBackup=false
│       └── res/xml/network_security_config.xml  ← Exige HTTPS (cleartextTrafficPermitted=false)
├── e2e/
│   └── appium/
│       ├── wdio.conf.ts                         ← Capacidades multi-emulador (Android API 33/34 e iOS)
│       └── tareas.e2e.ts                        ← Flujo E2E automatizado (Login, GPS, API y Seguridad)
├── scripts/
│   └── security-audit.mjs                       ← Auditoría de seguridad estática (SAST) automatizada
├── src/
│   ├── index.html                               ← Política Content-Security-Policy (CSP)
│   ├── main.ts                                  ← Bootstrap con GlobalErrorHandler y provideHttpClient()
│   ├── environments/
│   │   ├── environment.ts                       ← API HTTPS, syncIntervalMs, sessionTtlMs y config Firebase
│   │   └── environment.prod.ts                  ← Configuración de producción
│   └── app/
│       ├── models/tarea.model.ts                ← Interfaces Tarea, Ubicacion y DatosAdicionalesTarea
│       ├── login/                               ← Login y registro con medidor de fortaleza de contraseña
│       ├── tab1/                                ← Tareas: cámara, GPS, sync en tiempo real y datos API
│       ├── tab2/                                ← Diagnóstico: entorno emulador, métricas ms y logs en vivo
│       ├── tab3/                                ← Seguridad: auditoría en tiempo real y pruebas de penetración
│       └── services/
│           ├── cifrado.service.ts               ← AES-256-GCM, PBKDF2-SHA256, sanitización XSS y URLs
│           ├── firebase-auth.adapter.ts         ← Adaptador de Firebase Authentication
│           ├── auth.service.ts                  ← Autenticación híbrida, bloqueo fuerza bruta y TTL
│           ├── almacenamiento.service.ts        ← Persistencia offline cifrada + detección de tampering
│           ├── api-tareas.service.ts            ← Sync en tiempo real + datos adicionales (/users, /comments)
│           ├── camara.service.ts                ← Cámara con compresión, validación y telemetría
│           ├── ubicacion.service.ts             ← GPS con validación de coordenadas y telemetría
│           ├── diagnostico.service.ts           ← Logger estructurado, profiler ms y GlobalErrorHandler
│           └── seguridad-auditoria.service.ts   ← Motor de auditoría (8 controles) y pentest (4 vectores)
├── capacitor.config.ts                          ← Configuración endurecida + depuración en emulador
└── package.json                                 ← Scripts de build, test, lint, auditoría y Appium
```

---

## 5. Seguridad, Cifrado y Auditoría Implementada

### 5.1 Autenticación Robusta Híbrida (`AuthService` + `FirebaseAuthAdapter`)
- **Firebase Authentication:** Integrado mediante `firebase/app` y `firebase/auth` (`createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `signOut`). Al ingresar credenciales de proyecto en `src/environments/environment.ts` (`firebase.apiKey`, `authDomain`, `projectId`, `appId`), la app opera automáticamente contra Firebase Auth.
- **Modo Local Seguro Offline (respaldo automático):** Si no hay credenciales de Firebase configuradas, utiliza derivación **PBKDF2-SHA256** con **100.000 iteraciones** y *salt* aleatorio de 16 bytes por usuario, con comparación en tiempo constante.
- **Política de contraseñas seguras:** Exige mínimo 8 caracteres, mayúsculas, minúsculas y números, con medidor visual en tiempo real en `/login`.
- **Protección contra fuerza bruta:** Bloquea temporalmente la cuenta (5 minutos) tras 5 intentos fallidos consecutivos.
- **Expiración de sesión (TTL):** Cada sesión incorpora token seguro y fecha de expiración (8 horas); al expirar, `authGuard` y `AuthService` la revocan automáticamente.

### 5.2 Protección de Datos en Reposo y en Tránsito (`CifradoService` + `AlmacenamientoService`)
- **Cifrado AES-256-GCM:** Todas las tareas (título, descripción, fotografía y coordenadas GPS) se cifran con clave derivada de 256 bits, vector de inicialización (IV) aleatorio de 12 bytes y *salt* de 16 bytes antes de almacenarse en `Capacitor Preferences`.
- **Verificación de integridad (Anti-Tampering):** El modo GCM valida la etiqueta de autenticación en cada lectura; si el paquete cifrado es alterado manualmente en el dispositivo, se bloquea la carga y se registra una alerta crítica en `DiagnosticoService`.
- **Prevención de XSS y endurecimiento:** Sanitización de entradas (`sanitizarTexto`), validación estricta de URLs (`https://` y `data:image/`), política **CSP** en `src/index.html`, `allowBackup="false"` y `network_security_config.xml` con `cleartextTrafficPermitted="false"` en Android.

### 5.3 Auditorías de Seguridad y Pruebas de Penetración
1. **Auditoría en Tiempo Real (Pestaña `Seguridad` / `SeguridadAuditoriaService`):** Evalúa 8 controles (`SEC-01` a `SEC-08`): HTTPS, AES-256-GCM con IV único, almacenamiento cifrado en reposo, credenciales PBKDF2/Firebase, vigencia TTL, CSP activa, sanitización XSS y validación de URLs.
2. **Pruebas de Penetración en Sandbox (`PEN-01` a `PEN-04`):**
   - `PEN-01`: Inyección de 4 vectores XSS (`<script>`, `<img onerror>`, `<svg onload>`, `javascript:`).
   - `PEN-02`: Manipulación de 1 byte en el ciphertext AES-GCM (verifica rechazo por integridad).
   - `PEN-03`: Simulación de ataque de fuerza bruta con 5 intentos fallidos (verifica bloqueo automático).
   - `PEN-04`: Validación contra contraseñas débiles y de diccionario.
3. **Auditoría Estática SAST (`npm run audit:security`):** Escanea el código fuente, `index.html`, `capacitor.config.ts` y `AndroidManifest.xml` obteniendo **7/7 controles aprobados (100 %)**.

---

## 6. Configuración de Emuladores y Técnicas de Depuración (Rúbrica Indicadores 1 y 2)

### 6.1 Emuladores Multiplataforma Configurados
- **Capacitor Android (`android/`):** Proyecto nativo sincronizado con los 7 plugins de Capacitor, permisos de cámara y geolocalización, `androidScheme: 'https'` (habilita Web Crypto API dentro del WebView) y `webContentsDebuggingEnabled: true`.
- **Perfiles de Emulación (`e2e/appium/wdio.conf.ts`):**
  - `android-api34`: Android 14 (API 34) — Pixel 7 (`UiAutomator2`).
  - `android-api33`: Android 13 (API 33) — Pixel 5 (`UiAutomator2`).
  - `ios`: iOS 17.4 — iPhone 15 Simulator (`XCUITest`).
- **Escenarios cubiertos:** Permisos concedidos/denegados de cámara y GPS, coordenadas GPS inyectadas (`setGeoLocation`), pérdida y recuperación de conectividad (modo offline/online en `Tab2`), y tamaños de pantalla móviles.

### 6.2 Técnicas de Depuración y Optimización de Rendimiento
- **Depuración Remota en Emulador:** Inspección del WebView mediante `chrome://inspect/#devices` (Chrome DevTools Protocol vía `adb forward`) y registro nativo con `adb logcat | findstr Capacitor`.
- **Errores reales detectados y resueltos durante la depuración en el emulador Android (`Medium_Phone_API_37.0`):**
  1. **Resolución automática de JDK 21 en Gradle:** Los plugins de Capacitor 8 requerían toolchain Java 21; se integró `org.gradle.toolchains.foojay-resolver-convention` en `android/settings.gradle` logrando compilación exitosa (`BUILD SUCCESSFUL`).
  2. **Reactividad en modo *zoneless* de Angular 22:** Al ejecutar operaciones `async/await` (auditoría, pentest, importación API) en WebView Android sin `zone.js`, los indicadores de carga no se actualizaban hasta un nuevo evento; se corrigió incorporando `ChangeDetectorRef.markForCheck()` tras cada operación asíncrona en `LoginPage`, `Tab1Page`, `Tab2Page` y `Tab3Page`.
  3. **Timeout de GPS en arranque frío del emulador:** La consola de diagnóstico (`Tab2`) registró `Could not obtain location in time`; se amplió el tiempo de espera en `UbicacionService` de 3 s a 8 s.
- **Panel de Diagnóstico Integrado (`Tab2Page` + `DiagnosticoService`):**
  - Mide latencia exacta (`performance.now()`) de cámara, GPS, cifrado AES-256-GCM, PBKDF2 y peticiones API (promedio y máximo en ms).
  - Consola de eventos en vivo con filtros (`todos`, `info`, `security`, `error`) y simulador de conectividad offline/online.
  - Captura global de excepciones mediante `GlobalErrorHandler` para evitar bloqueos de la interfaz.
- **Optimizaciones aplicadas:**
  - Eliminación de consultas N+1 al importar tareas (se consulta `/users` en paralelo mediante `forkJoin`).
  - Compresión automática de fotografías en canvas (máx. 400 px, JPEG 60 %) para cuidar memoria y cuota de almacenamiento.
  - Migración de todas las plantillas al nuevo control flow nativo de Angular 22 (`@if` y `@for` con `track`), reduciendo el costo de detección de cambios.
  - Carga diferida (*lazy loading*) de todas las pestañas (`tab1`, `tab2`, `tab3`, `login`).

---

## 7. Pruebas Automatizadas (Rúbrica Indicador 3)

### 7.1 Suite Unitaria, Integración y Seguridad (Vitest)
Comando de ejecución:
```bash
npm run test:ci
```

| Archivo de Prueba | Tests | Cobertura Principal |
|---|---|---|
| `cifrado.service.spec.ts` | 7 | Cifrado/descifrado AES-256-GCM, IV único, detección de tampering, clave errónea, PBKDF2 con salt aleatorio, fortaleza de password, XSS y URLs |
| `auth.service.spec.ts` | 10 | Registro PBKDF2, política de contraseñas, duplicados, login, bloqueo fuerza bruta (5 intentos), expiración de sesión (TTL), logout y Firebase Auth |
| `almacenamiento.service.spec.ts` | 4 | Cifrado en reposo (sin texto plano), sanitización XSS, detección de manipulación (tampering) y aislamiento por usuario |
| `seguridad-auditoria.service.spec.ts` | 2 | Auditoría automatizada (8 controles) y suite de pentest (4 vectores al 100 %) |
| `api-tareas.service.spec.ts` | 6 | Importación con datos adicionales (`/users`), enriquecimiento individual (`/users/{id}` + `/comments`), sincronización `POST`, modo offline y tiempo real |
| `camara.service.spec.ts` | 5 | Captura de foto, parámetros, cancelación y manejo de errores |
| `ubicacion.service.spec.ts` | 5 | Coordenadas GPS, alta precisión, permiso denegado y URL segura Google Maps |
| `diagnostico.service.spec.ts` | 4 | Logs estructurados, métricas de rendimiento, `GlobalErrorHandler` y reporte JSON |
| `tab1.page.spec.ts` | 6 | Flujo completo cámara + GPS + sanitización XSS + enriquecimiento API + logout |
| `tab2.page.spec.ts` | 3 | Diagnóstico de entorno, simulación offline/online y filtros de consola |
| `tab3.page.spec.ts` | 3 | Ejecución de auditoría de seguridad y pruebas de penetración desde la UI |
| `login.page.spec.ts` | 4 | Proveedor activo, login exitoso, manejo de errores y medidor de fortaleza |
| Componentes base (`app`, `tabs`, `explore`) | 3 | Inicialización de arquitectura Ionic/Angular |
| **Total** | **62** | **15 archivos de prueba — 62/62 pruebas aprobadas (100 %)** |

### 7.2 Suite E2E en Emuladores (Appium + WebdriverIO)
Archivo: [`e2e/appium/tareas.e2e.ts`](e2e/appium/tareas.e2e.ts) · Configuración: [`e2e/appium/wdio.conf.ts`](e2e/appium/wdio.conf.ts)
- Cambia automáticamente al contexto `WEBVIEW` de Capacitor.
- Ejecuta el recorrido extremo a extremo: registro seguro → inyección GPS (`setGeoLocation`) → creación de tarea cifrada → importación API → ejecución de Auditoría y Pentest (verificando 100 % en UI).

---

## 8. Evidencia Visual en Emulador Android (`Medium_Phone_API_37.0`)

Todas las capturas fueron obtenidas directamente desde la APK compilada (`app-debug.apk`) ejecutándose en el emulador Android `Medium_Phone_API_37.0`:

### 8.1 Autenticación Segura y Fortaleza de Contraseña (`/login`)
<p align="center">
  <img src="screenshots-u3/01-login.png" alt="Pantalla de inicio de sesión seguro" width="280" />
  <img src="screenshots-u3/02-registro-fortaleza.png" alt="Registro con medidor de fortaleza de contraseña" width="280" />
</p>

### 8.2 Gestión de Tareas Cifradas, Sincronización en Tiempo Real y Datos Adicionales de API (`Tab 1`)
<p align="center">
  <img src="screenshots-u3/03-tareas-estado-sync.png" alt="Estado AES-256, En línea y sincronización en tiempo real" width="280" />
  <img src="screenshots-u3/05-tareas-api-enriquecidas.png" alt="Tareas importadas y enriquecidas con metadatos desde API" width="280" />
</p>

### 8.3 Diagnóstico de Emulador, Métricas de Rendimiento y Consola de Depuración (`Tab 2`)
<p align="center">
  <img src="screenshots-u3/06-diagnostico-metricas.png" alt="Entorno Android Capacitor y métricas de rendimiento en ms" width="280" />
  <img src="screenshots-u3/07-diagnostico-consola.png" alt="Consola de depuración en vivo en emulador Android" width="280" />
</p>

### 8.4 Auditoría de Seguridad (100 % · 8/8) y Pruebas de Penetración (100 % · 4/4) (`Tab 3`)
<p align="center">
  <img src="screenshots-u3/08-seguridad-auditoria.png" alt="Auditoría de seguridad 8 de 8 aprobada en Android" width="280" />
  <img src="screenshots-u3/09-seguridad-pentest.png" alt="Pruebas de penetración 4 de 4 mitigadas en Android" width="280" />
</p>

---

## 9. Comandos de Ejecución y Verificación

```bash
# 1. Instalar dependencias
npm install

# 2. Ejecutar servidor de desarrollo en navegador (http://localhost:8100)
ionic serve

# 3. Ejecutar todas las pruebas automatizadas (62 tests Vitest)
npm run test:ci

# 4. Ejecutar análisis estático de código (ESLint)
npm run lint

# 5. Ejecutar auditoría de seguridad estática (SAST)
npm run audit:security

# 6. Compilar producción y sincronizar proyecto nativo Android (Capacitor)
npm run cap:sync

# 7. Abrir proyecto nativo en Android Studio para lanzar en emulador AVD
npm run cap:android

# 8. Ejecutar pruebas E2E automatizadas en emulador con Appium
# (requiere Appium Server activo y emulador Android/iOS iniciado)
npm run e2e:appium
```

> **Nota para activar Firebase Authentication en la nube:** completar las propiedades de `firebase` en [`src/environments/environment.ts`](src/environments/environment.ts) y [`src/environments/environment.prod.ts`](src/environments/environment.prod.ts). Sin credenciales, la aplicación funciona de inmediato en modo local seguro con PBKDF2 + AES-256-GCM.
