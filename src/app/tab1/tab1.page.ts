import { ChangeDetectorRef, Component, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButtons,
  IonCard, IonCardHeader, IonCardTitle, IonCardContent,
  IonItem, IonLabel, IonInput, IonButton, IonIcon,
  IonList, IonBadge, IonSpinner, IonChip, IonToggle, ToastController, NavController
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addCircleOutline, saveOutline, closeOutline, pencilOutline, trashOutline,
  cameraOutline, locationOutline, cloudUploadOutline, cloudDownloadOutline,
  checkmarkCircle, timeOutline, logOutOutline, personCircleOutline,
  lockClosedOutline, syncOutline, sparklesOutline, wifiOutline, cloudOfflineOutline
} from 'ionicons/icons';

import { Tarea, Ubicacion } from '../models/tarea.model';
import { CamaraService } from '../services/camara.service';
import { UbicacionService } from '../services/ubicacion.service';
import { AlmacenamientoService } from '../services/almacenamiento.service';
import { ApiTareasService } from '../services/api-tareas.service';
import { AuthService } from '../services/auth.service';
import { CifradoService } from '../services/cifrado.service';

@Component({
  selector: 'app-tab1',
  templateUrl: 'tab1.page.html',
  styleUrls: ['tab1.page.scss'],
  imports: [
    FormsModule,
    CommonModule,
    IonHeader, IonToolbar, IonTitle, IonContent, IonButtons,
    IonCard, IonCardHeader, IonCardTitle, IonCardContent,
    IonItem, IonLabel, IonInput, IonButton, IonIcon,
    IonList, IonBadge, IonSpinner, IonChip, IonToggle
  ],
})
export class Tab1Page implements OnDestroy {
  // Servicios
  private camaraService = inject(CamaraService);
  ubicacionService = inject(UbicacionService);
  private almacenamiento = inject(AlmacenamientoService);
  api = inject(ApiTareasService);
  private cifrado = inject(CifradoService);
  private toastCtrl = inject(ToastController);
  auth = inject(AuthService);
  private navCtrl = inject(NavController);
  private cdr = inject(ChangeDetectorRef);

  // Estado de la página
  tareas: Tarea[] = [];
  nuevoTitulo: string = '';
  nuevaDescripcion: string = '';
  nuevaFoto: string | null = null;  // Foto capturada en el formulario
  editandoId: number | null = null; // null = modo agregar, número = modo editar
  cargando: boolean = false;        // Muestra un spinner mientras se trabaja
  syncTiempoReal: boolean = true;   // Sincronización automática en tiempo real

  constructor() {
    addIcons({
      addCircleOutline, saveOutline, closeOutline, pencilOutline, trashOutline,
      cameraOutline, locationOutline, cloudUploadOutline, cloudDownloadOutline,
      checkmarkCircle, timeOutline, logOutOutline, personCircleOutline,
      lockClosedOutline, syncOutline, sparklesOutline, wifiOutline, cloudOfflineOutline
    });
  }

  async ionViewWillEnter() {
    try {
      this.tareas = await this.almacenamiento.cargarTareas();
    } catch {
      this.tareas = [];
      this.mostrarMensaje(
        'Alerta de seguridad: se detectó un error de integridad en el almacén local cifrado.',
        'danger'
      );
    }

    if (this.syncTiempoReal) {
      this.activarSyncTiempoReal();
    }
    this.cdr.markForCheck();
  }

  ionViewWillLeave() {
    this.api.detenerSincronizacionTiempoReal();
  }

  ngOnDestroy() {
    this.api.detenerSincronizacionTiempoReal();
  }

  trackByTarea(_index: number, tarea: Tarea): number {
    return tarea.id;
  }

  // ===== SINCRONIZACIÓN EN TIEMPO REAL =====
  alternarSyncTiempoReal(activo: boolean) {
    this.syncTiempoReal = activo;
    if (activo) {
      this.activarSyncTiempoReal();
      this.mostrarMensaje('Sincronización automática en tiempo real activada', 'success');
    } else {
      this.api.detenerSincronizacionTiempoReal();
      this.mostrarMensaje('Sincronización en tiempo real pausada (modo manual)', 'medium');
    }
  }

  private activarSyncTiempoReal() {
    this.api.iniciarSincronizacionTiempoReal(
      () => this.tareas,
      async (enviadas) => {
        await this.almacenamiento.guardarTareas(this.tareas);
        this.mostrarMensaje(`Sync en tiempo real: ${enviadas} tarea(s) sincronizada(s)`, 'success');
        this.cdr.markForCheck();
      }
    );
  }

  // ===== AUTENTICACIÓN =====
  async cerrarSesion() {
    this.api.detenerSincronizacionTiempoReal();
    await this.auth.cerrarSesion();
    this.tareas = [];
    this.limpiarFormulario();
    this.cdr.markForCheck();
    // navigateRoot limpia el historial: no se puede volver a las tareas con "atrás"
    await this.navCtrl.navigateRoot('/login');
  }

  get pendientesDeSincronizar(): number {
    return this.tareas.filter((t) => !t.sincronizada).length;
  }

  // ===== CÁMARA =====
  async tomarFoto() {
    const foto = await this.camaraService.tomarFoto();
    if (foto) {
      this.nuevaFoto = foto;
      this.cdr.markForCheck();
    }
  }

  quitarFoto() {
    this.nuevaFoto = null;
  }

  // ===== AGREGAR / EDITAR =====
  async guardarTarea() {
    const tituloLimpio = this.cifrado.sanitizarTexto(this.nuevoTitulo);
    if (tituloLimpio === '') return;
    const descripcionLimpia = this.cifrado.sanitizarTexto(this.nuevaDescripcion);

    if (this.editandoId !== null) {
      // Modo editar: actualizar la tarea existente
      const tarea = this.tareas.find((t) => t.id === this.editandoId);
      if (tarea) {
        tarea.titulo = tituloLimpio;
        tarea.descripcion = descripcionLimpia;
        tarea.foto = this.nuevaFoto ?? undefined;
        tarea.sincronizada = false; // Cambió, hay que volver a sincronizar
      }
      this.editandoId = null;
    } else {
      // Modo agregar: se obtiene la ubicación GPS al crear la tarea
      this.cargando = true;
      this.cdr.markForCheck();
      const ubicacion: Ubicacion | null = await this.ubicacionService.obtenerUbicacion();
      this.cargando = false;

      if (!ubicacion) {
        this.mostrarMensaje('No se pudo obtener la ubicación. La tarea se guardó sin GPS.', 'warning');
      }

      this.tareas.push({
        id: Date.now(),
        titulo: tituloLimpio,
        descripcion: descripcionLimpia,
        foto: this.nuevaFoto ?? undefined,
        ubicacion: ubicacion ?? undefined,
        fechaCreacion: new Date().toISOString(),
        sincronizada: false,
        origen: 'local',
        datosAdicionales: {
          prioridad: 'media',
        },
      });
    }

    await this.almacenamiento.guardarTareas(this.tareas);
    this.limpiarFormulario();
    this.cdr.markForCheck();

    // Si la sincronización en tiempo real está activa y hay conexión, sincronizar de inmediato
    if (this.syncTiempoReal && this.api.estaEnLinea && this.api.sincronizacionTiempoRealActiva) {
      try {
        const enviadas = await this.api.sincronizarTareas(this.tareas);
        if (enviadas > 0) {
          await this.almacenamiento.guardarTareas(this.tareas);
        }
      } catch {
        // Queda guardada localmente cifrada para sincronizar cuando vuelva la red
      } finally {
        this.cdr.markForCheck();
      }
    }
  }

  editarTarea(tarea: Tarea) {
    this.editandoId = tarea.id;
    this.nuevoTitulo = tarea.titulo;
    this.nuevaDescripcion = tarea.descripcion;
    this.nuevaFoto = tarea.foto ?? null;
  }

  cancelarEdicion() {
    this.limpiarFormulario();
  }

  async eliminarTarea(id: number) {
    this.tareas = this.tareas.filter((t) => t.id !== id);
    if (this.editandoId === id) {
      this.limpiarFormulario();
    }
    await this.almacenamiento.guardarTareas(this.tareas);
  }

  // ===== API EXTERNA =====
  async importarTareas() {
    this.cargando = true;
    this.cdr.markForCheck();
    try {
      const importadas = await this.api.importarTareas(5);
      this.tareas = [...this.tareas, ...importadas];
      await this.almacenamiento.guardarTareas(this.tareas);
      this.mostrarMensaje(`Se importaron ${importadas.length} tareas con metadatos desde la API`, 'success');
    } catch {
      this.mostrarMensaje('Error al importar tareas. Revisa tu conexión a internet.', 'danger');
    } finally {
      this.cargando = false;
      this.cdr.markForCheck();
    }
  }

  async enriquecerTarea(tarea: Tarea) {
    this.cargando = true;
    this.cdr.markForCheck();
    try {
      const datos = await this.api.obtenerDatosAdicionales(tarea.id);
      tarea.datosAdicionales = datos;
      await this.almacenamiento.guardarTareas(this.tareas);
      this.mostrarMensaje(`Datos adicionales cargados (${datos.autorNombre})`, 'success');
    } catch {
      this.mostrarMensaje('No se pudieron obtener datos adicionales desde la API.', 'warning');
    } finally {
      this.cargando = false;
      this.cdr.markForCheck();
    }
  }

  async sincronizarTareas() {
    this.cargando = true;
    this.cdr.markForCheck();
    try {
      const enviadas = await this.api.sincronizarTareas(this.tareas);
      await this.almacenamiento.guardarTareas(this.tareas);
      const mensaje = enviadas > 0
        ? `Se sincronizaron ${enviadas} tareas con el servidor`
        : 'Todas las tareas ya estaban sincronizadas';
      this.mostrarMensaje(mensaje, 'success');
    } catch {
      this.mostrarMensaje('Error al sincronizar. Las tareas siguen guardadas cifradas en el dispositivo.', 'danger');
    } finally {
      this.cargando = false;
      this.cdr.markForCheck();
    }
  }

  // ===== UTILIDADES =====
  private limpiarFormulario() {
    this.editandoId = null;
    this.nuevoTitulo = '';
    this.nuevaDescripcion = '';
    this.nuevaFoto = null;
  }

  private async mostrarMensaje(mensaje: string, color: string) {
    const toast = await this.toastCtrl.create({
      message: mensaje,
      duration: 2500,
      color,
      position: 'bottom',
    });
    await toast.present();
  }
}
