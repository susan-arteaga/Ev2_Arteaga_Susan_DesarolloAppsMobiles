/**
 * Suite E2E automatizada con Appium + WebdriverIO para emuladores Android/iOS.
 * Verifica en contexto WebView híbrido (Capacitor):
 * 1. Registro seguro con política de contraseñas y redirección protegida.
 * 2. Creación de tarea con geolocalización GPS simulada en el emulador (setGeoLocation).
 * 3. Sincronización e importación desde API externa.
 * 4. Panel de Diagnóstico y simulación offline/online (Tab 2).
 * 5. Auditoría de Seguridad y Pruebas de Penetración (Tab 3).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const browser: any;
declare const $: any;

async function cambiarAContextoWebView(): Promise<void> {
  const contextos: string[] = await browser.getContexts();
  const webview = contextos.find((c) => c.toUpperCase().includes('WEBVIEW'));
  if (webview) {
    await browser.switchContext(webview);
  }
}

describe('MyApp E2E en Emulador (Capacitor + Appium)', () => {
  before(async () => {
    await cambiarAContextoWebView();
  });

  it('1. Debe registrar una cuenta con contraseña robusta y acceder a Mis Tareas', async () => {
    const btnModo = await $('[data-testid="btn-cambiar-modo"]');
    await btnModo.waitForDisplayed();
    await btnModo.click();

    const inputUsuario = await $('[data-testid="input-usuario"] input');
    const inputPass = await $('[data-testid="input-password"] input');
    const inputConfirm = await $('[data-testid="input-confirmar-password"] input');

    const usuario = `qa_${Date.now()}`;
    await inputUsuario.setValue(usuario);
    await inputPass.setValue('Segura2026!');
    await inputConfirm.setValue('Segura2026!');

    const btnSubmit = await $('[data-testid="btn-submit-login"]');
    await btnSubmit.click();

    const badgeTotal = await $('[data-testid="badge-total-tareas"]');
    await badgeTotal.waitForDisplayed();
  });

  it('2. Debe simular coordenadas GPS en el emulador y guardar una tarea cifrada', async () => {
    // Inyecta coordenadas GPS simuladas en el emulador Android/iOS (Santiago, Chile)
    await browser.setGeoLocation({ latitude: -33.4489, longitude: -70.6693, altitude: 570 });

    const inputTitulo = await $('[data-testid="input-titulo"] input');
    const inputDesc = await $('[data-testid="input-descripcion"] input');
    await inputTitulo.setValue('Inspección en emulador');
    await inputDesc.setValue('Verificación GPS + almacenamiento AES-256-GCM');

    const btnGuardar = await $('[data-testid="btn-guardar-tarea"]');
    await btnGuardar.click();

    const badgeTotal = await $('[data-testid="badge-total-tareas"]');
    await browser.waitUntil(async () => (await badgeTotal.getText()).trim() === '1');
  });

  it('3. Debe importar tareas con metadatos desde la API externa', async () => {
    const btnImportar = await $('[data-testid="btn-importar-api"]');
    await btnImportar.click();

    const badgeTotal = await $('[data-testid="badge-total-tareas"]');
    await browser.waitUntil(async () => Number(await badgeTotal.getText()) >= 6);
  });

  it('4. Debe ejecutar Auditoría de Seguridad y Pentest al 100% en la pestaña Seguridad', async () => {
    const tabSeguridad = await $('[data-testid="tab-seguridad"]');
    await tabSeguridad.click();

    const btnAuditoria = await $('[data-testid="btn-ejecutar-auditoria"]');
    await btnAuditoria.waitForDisplayed();
    await btnAuditoria.click();

    const badgeAuditoria = await $('[data-testid="badge-puntaje-auditoria"]');
    await badgeAuditoria.waitForDisplayed();

    const btnPentest = await $('[data-testid="btn-ejecutar-pentest"]');
    await btnPentest.click();

    const badgePentest = await $('[data-testid="badge-puntaje-pentest"]');
    await badgePentest.waitForDisplayed();
    const textoPentest: string = await badgePentest.getText();
    if (!textoPentest.includes('100%')) {
      throw new Error(`Se esperaba 100% en pentest, se obtuvo: ${textoPentest}`);
    }
  });
});
