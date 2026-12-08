import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonHeader, IonToolbar, IonTitle, IonContent,
  IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent,
  IonList, IonItem, IonLabel, IonBadge, IonButton, IonIcon, IonSegment, IonSegmentButton, IonToggle
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  phonePortraitOutline, speedometerOutline, bugOutline, trashOutline,
  refreshOutline, wifiOutline, cloudOfflineOutline
} from 'ionicons/icons';
import {
  DiagnosticoService,
  EntradaLog,
  InfoEntorno,
  MetricaRendimiento,
  NivelLog,
} from '../services/diagnostico.service';
import { ApiTareasService } from '../services/api-tareas.service';

@Component({
  selector: 'app-tab2',
  templateUrl: 'tab2.page.html',
  styleUrls: ['tab2.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonHeader, IonToolbar, IonTitle, IonContent,
    IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent,
    IonList, IonItem, IonLabel, IonBadge, IonButton, IonIcon, IonSegment, IonSegmentButton, IonToggle
  ],
})
export class Tab2Page {
  private diagnostico = inject(DiagnosticoService);
  api = inject(ApiTareasService);
  private cdr = inject(ChangeDetectorRef);

  entorno: InfoEntorno = this.diagnostico.obtenerInfoEntorno();
  metricas: MetricaRendimiento[] = [];
  logs: EntradaLog[] = [];
  filtroNivel: NivelLog | 'todos' = 'todos';

  constructor() {
    addIcons({
      phonePortraitOutline, speedometerOutline, bugOutline, trashOutline,
      refreshOutline, wifiOutline, cloudOfflineOutline
    });
    this.actualizarDatos();
  }

  ionViewWillEnter() {
    this.actualizarDatos();
  }

  actualizarDatos() {
    this.entorno = this.diagnostico.obtenerInfoEntorno();
    this.metricas = this.diagnostico.obtenerMetricas();
    this.logs = this.diagnostico.obtenerLogs(this.filtroNivel);
    this.cdr.markForCheck();
  }

  cambiarFiltro(valor: string | number | undefined) {
    this.filtroNivel = (valor as NivelLog | 'todos') || 'todos';
    this.logs = this.diagnostico.obtenerLogs(this.filtroNivel);
  }

  alternarRedSimulada(enLinea: boolean) {
    this.api.simularConectividad(enLinea);
    this.actualizarDatos();
  }

  limpiarLogs() {
    this.diagnostico.limpiarLogs();
    this.actualizarDatos();
  }

  colorNivel(nivel: NivelLog): string {
    switch (nivel) {
      case 'error':
        return 'danger';
      case 'warn':
        return 'warning';
      case 'security':
        return 'tertiary';
      default:
        return 'primary';
    }
  }
}
