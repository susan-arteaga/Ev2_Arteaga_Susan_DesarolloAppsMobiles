import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Tab2Page } from './tab2.page';
import { DiagnosticoService } from '../services/diagnostico.service';

describe('Tab2Page (panel de diagnóstico, emulador y rendimiento)', () => {
  let component: Tab2Page;
  let fixture: ComponentFixture<Tab2Page>;
  let diagnostico: DiagnosticoService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    diagnostico = TestBed.inject(DiagnosticoService);
    diagnostico.limpiarTodo();

    fixture = TestBed.createComponent(Tab2Page);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe crearse la página con información del entorno', () => {
    expect(component).toBeTruthy();
    expect(component.entorno.plataforma).toBeTruthy();
  });

  it('debe simular modo offline y registrar evento de emulador', () => {
    component.alternarRedSimulada(false);

    expect(component.api.estaEnLinea).toBe(false);
    expect(component.logs.some((l) => l.categoria === 'EMULADOR')).toBe(true);
  });

  it('debe filtrar y limpiar logs de depuración', () => {
    diagnostico.registrar('info', 'API', 'Info test');
    diagnostico.registrar('error', 'SISTEMA', 'Error test');
    component.actualizarDatos();

    component.cambiarFiltro('error');
    expect(component.logs.length).toBe(1);
    expect(component.logs[0].nivel).toBe('error');

    component.limpiarLogs();
    expect(component.logs.length).toBe(0);
  });
});
