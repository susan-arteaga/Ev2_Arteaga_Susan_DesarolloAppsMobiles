import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import {
  IonHeader, IonToolbar, IonTitle, IonContent,
  IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent,
  IonItem, IonInput, IonButton, IonIcon, IonText, IonBadge, IonProgressBar, NavController
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { logInOutline, personAddOutline, shieldCheckmarkOutline, lockClosedOutline } from 'ionicons/icons';
import { AuthService } from '../services/auth.service';
import { CifradoService, FortalezaPassword } from '../services/cifrado.service';

@Component({
  selector: 'app-login',
  templateUrl: 'login.page.html',
  styleUrls: ['login.page.scss'],
  imports: [
    FormsModule, CommonModule,
    IonHeader, IonToolbar, IonTitle, IonContent,
    IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent,
    IonItem, IonInput, IonButton, IonIcon, IonText, IonBadge, IonProgressBar
  ],
})
export class LoginPage {
  auth = inject(AuthService);
  private cifrado = inject(CifradoService);
  private navCtrl = inject(NavController);
  private cdr = inject(ChangeDetectorRef);

  modoRegistro = false;  // false = iniciar sesión, true = crear cuenta
  usuario = '';
  password = '';
  confirmarPassword = '';
  error = '';
  cargando = false;

  constructor() {
    addIcons({ logInOutline, personAddOutline, shieldCheckmarkOutline, lockClosedOutline });
  }

  get fortaleza(): FortalezaPassword {
    return this.cifrado.evaluarFortalezaPassword(this.password);
  }

  get colorFortaleza(): string {
    switch (this.fortaleza.nivel) {
      case 'fuerte':
        return 'success';
      case 'media':
        return 'primary';
      case 'debil':
        return 'warning';
      default:
        return 'danger';
    }
  }

  get etiquetaProveedor(): string {
    return this.auth.proveedorActivo === 'firebase'
      ? 'Firebase Authentication'
      : 'Local Seguro · PBKDF2 + AES-256-GCM';
  }

  cambiarModo() {
    this.modoRegistro = !this.modoRegistro;
    this.error = '';
    this.password = '';
    this.confirmarPassword = '';
  }

  async enviar() {
    this.error = '';

    if (this.modoRegistro && this.password !== this.confirmarPassword) {
      this.error = 'Las contraseñas no coinciden';
      return;
    }

    this.cargando = true;
    try {
      if (this.modoRegistro) {
        await this.auth.registrar(this.usuario, this.password);
      } else {
        await this.auth.iniciarSesion(this.usuario, this.password);
      }
      this.usuario = '';
      this.password = '';
      this.confirmarPassword = '';
      // navigateRoot limpia el historial: no se puede volver al login con "atrás"
      await this.navCtrl.navigateRoot('/tabs/tab1');
    } catch (e) {
      this.error = e instanceof Error ? e.message : 'Ocurrió un error';
    } finally {
      this.cargando = false;
      this.cdr.markForCheck();
    }
  }
}
