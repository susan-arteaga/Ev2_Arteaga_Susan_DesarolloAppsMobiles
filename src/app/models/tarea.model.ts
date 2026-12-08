// Coordenadas GPS donde se creó la tarea
export interface Ubicacion {
  latitud: number;
  longitud: number;
}

export type PrioridadTarea = 'alta' | 'media' | 'baja';

// Datos adicionales enriquecidos desde la API externa (Evaluación U3)
export interface DatosAdicionalesTarea {
  autorNombre?: string;
  autorEmail?: string;
  empresa?: string;
  prioridad: PrioridadTarea;
  comentariosCount?: number;
  ultimaSincronizacion?: string;
}

// Modelo de una tarea (ampliado en Parte 2 y Evaluación U3)
export interface Tarea {
  id: number;
  titulo: string;
  descripcion: string;
  foto?: string;                             // Imagen capturada con la cámara (data URL base64)
  ubicacion?: Ubicacion;                     // Ubicación GPS al momento de crear la tarea
  fechaCreacion: string;                     // Fecha en formato ISO
  sincronizada: boolean;                     // true si ya se envió a la API remota
  origen: 'local' | 'api';                   // 'api' si fue importada desde la API externa
  datosAdicionales?: DatosAdicionalesTarea;  // Metadatos enriquecidos desde API externa
}
