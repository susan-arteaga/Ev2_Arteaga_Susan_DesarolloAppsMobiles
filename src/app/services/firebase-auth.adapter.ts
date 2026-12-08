import { InjectionToken } from '@angular/core';
import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { environment } from '../../environments/environment';

export interface FirebaseAuthResult {
  uid: string;
  email: string;
  token: string;
}

export interface FirebaseAuthProvider {
  readonly habilitado: boolean;
  registrar(email: string, password: string): Promise<FirebaseAuthResult>;
  iniciarSesion(email: string, password: string): Promise<FirebaseAuthResult>;
  cerrarSesion(): Promise<void>;
}

/**
 * Adaptador oficial para Firebase Authentication.
 * Se activa automáticamente cuando `environment.firebase.apiKey` tiene credenciales válidas.
 */
class FirebaseAuthAdapter implements FirebaseAuthProvider {
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;

  get habilitado(): boolean {
    const cfg = environment.firebase;
    return Boolean(cfg && cfg.apiKey && cfg.authDomain && cfg.projectId);
  }

  async registrar(email: string, password: string): Promise<FirebaseAuthResult> {
    const auth = this.obtenerInstanciaAuth();
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const token = await cred.user.getIdToken();
    return {
      uid: cred.user.uid,
      email: cred.user.email ?? email,
      token,
    };
  }

  async iniciarSesion(email: string, password: string): Promise<FirebaseAuthResult> {
    const auth = this.obtenerInstanciaAuth();
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const token = await cred.user.getIdToken();
    return {
      uid: cred.user.uid,
      email: cred.user.email ?? email,
      token,
    };
  }

  async cerrarSesion(): Promise<void> {
    if (this.auth) {
      await signOut(this.auth);
    }
  }

  private obtenerInstanciaAuth(): Auth {
    if (!this.habilitado) {
      throw new Error('Firebase Authentication no está configurado en environment.ts');
    }
    if (!this.app) {
      this.app = getApps().length > 0 ? getApps()[0] : initializeApp(environment.firebase);
    }
    if (!this.auth) {
      this.auth = getAuth(this.app);
    }
    return this.auth;
  }
}

export const FIREBASE_AUTH_PROVIDER = new InjectionToken<FirebaseAuthProvider>(
  'FirebaseAuthProvider',
  {
    providedIn: 'root',
    factory: () => new FirebaseAuthAdapter(),
  }
);
