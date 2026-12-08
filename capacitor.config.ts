import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cl.ipss.myapp.tareas',
  appName: 'MyApp Tareas Seguras',
  webDir: 'www',
  server: {
    // Ejecuta el WebView sobre HTTPS local para habilitar Web Crypto API (AES-256-GCM / PBKDF2)
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    // Habilita chrome://inspect para depuración remota en emuladores Android (AVD)
    webContentsDebuggingEnabled: true,
    allowMixedContent: false,
  },
  plugins: {
    Camera: {
      presentationStyle: 'fullscreen',
    },
  },
};

export default config;
