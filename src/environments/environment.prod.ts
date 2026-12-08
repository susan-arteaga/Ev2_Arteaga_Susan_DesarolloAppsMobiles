export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export const environment = {
  production: true,
  // API externa HTTPS para importar, enriquecer y sincronizar tareas
  apiUrl: 'https://jsonplaceholder.typicode.com',
  // Intervalo de sincronización automática en tiempo real (ms)
  syncIntervalMs: 30000,
  // Tiempo de expiración de sesión local (8 horas en ms)
  sessionTtlMs: 8 * 60 * 60 * 1000,
  // Configuración de Firebase Authentication (completar para producción en nube)
  firebase: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    appId: '',
  } as FirebaseConfig,
};
