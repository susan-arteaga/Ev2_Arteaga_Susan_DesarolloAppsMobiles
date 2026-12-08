import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonHeader, IonToolbar, IonTitle, IonContent,
  IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent,
  IonList, IonItem, IonLabel, IonBadge, IonButton, IonIcon, IonSpinner
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  shieldCheckmarkOutline, lockClosedOutline, bugOutline,
  checkmarkCircle, closeCircle, keyOutline, timeOutline
} from 'ionicons/icons';
import { AuthService } from '../services/auth.service';
import { AlmacenamientoService } from '../services/almacenamiento.service';
import {
  ReporteSeguridad,
  SeguridadAuditoriaService,
} from '../services/seguridad-auditoria.service';

@Component({
  selector: 'app-tab3',
  templateUrl: 'tab3.page.html',
  styleUrls: ['tab3.page.scss'],
  imports: [
    CommonModule,
    IonHeader, IonToolbar, IonTitle, IonContent,
    IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent,
    IonList, IonItem, IonLabel, IonBadge, IonButton, IonIcon, IonSpinner
  ],
})
export class Tab3Page {
  auth = inject(AuthService);
  almacenamiento = inject(AlmacenamientoService);
  private auditoria = inject(SeguridadAuditoriaService);
  private cdr = inject(ChangeDetectorRef);

  reporteAuditoria: ReporteSeguridad | null = null;
  reportePentest: ReporteSeguridad | null = null;
  ejecutando = false;

  constructor() {
    addIcons({
      shieldCheckmarkOutline, lockClosedOutline, bugOutline,
      checkmarkCircle, closeCircle, keyOutline, timeOutline
    });
  }

  async ejecutarAuditoria() {
    this.ejecutando = true;
    this.cdr.markForCheck();
    try {
      this.reporteAuditoria = await this.auditoria.ejecutarAuditoria();
    } finally {
      this.ejecutando = false;
      this.cdr.markForCheck();
    }
  }

  async ejecutarPentest() {
    this.ejecutando = true;
    this.cdr.markForCheck();
    try {
      this.reportePentest = await this.auditoria.ejecutarPruebasPenetracion();
    } finally {
      this.ejecutando = false;
      this.cdr.markForCheck();
    }
  }

  colorPuntaje(puntaje: number): string {
    if (puntaje >= 90) return 'success';
    if (puntaje >= 70) return 'warning';
    return 'danger';
  }
}
