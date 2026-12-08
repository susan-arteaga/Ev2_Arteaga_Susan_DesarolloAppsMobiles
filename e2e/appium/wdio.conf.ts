/**
 * Configuración de WebdriverIO + Appium para pruebas automatizadas E2E en emuladores
 * multiplataforma (Android API 33, Android API 34/35 e iOS Simulator).
 *
 * Uso:
 *   1. Iniciar servidor Appium:   npx appium
 *   2. Iniciar emulador Android:  emulator -avd Pixel_7_API_34
 *   3. Ejecutar suite E2E:        npm run e2e:appium
 *      (opcional: PLATFORM=android-api33 o PLATFORM=ios)
 */

export interface AppiumCapability {
  platformName: 'Android' | 'iOS';
  'appium:automationName': 'UiAutomator2' | 'XCUITest';
  'appium:deviceName': string;
  'appium:platformVersion': string;
  'appium:app'?: string;
  'appium:appPackage'?: string;
  'appium:appActivity'?: string;
  'appium:bundleId'?: string;
  'appium:autoGrantPermissions'?: boolean;
  'appium:chromedriverAutodownload'?: boolean;
  'appium:newCommandTimeout': number;
}

const perfilesEmulador: Record<string, AppiumCapability> = {
  'android-api34': {
    platformName: 'Android',
    'appium:automationName': 'UiAutomator2',
    'appium:deviceName': 'Pixel_7_API_34',
    'appium:platformVersion': '14.0',
    'appium:appPackage': 'cl.ipss.myapp.tareas',
    'appium:appActivity': '.MainActivity',
    'appium:autoGrantPermissions': true,
    'appium:chromedriverAutodownload': true,
    'appium:newCommandTimeout': 180,
  },
  'android-api33': {
    platformName: 'Android',
    'appium:automationName': 'UiAutomator2',
    'appium:deviceName': 'Pixel_5_API_33',
    'appium:platformVersion': '13.0',
    'appium:appPackage': 'cl.ipss.myapp.tareas',
    'appium:appActivity': '.MainActivity',
    'appium:autoGrantPermissions': true,
    'appium:chromedriverAutodownload': true,
    'appium:newCommandTimeout': 180,
  },
  ios: {
    platformName: 'iOS',
    'appium:automationName': 'XCUITest',
    'appium:deviceName': 'iPhone 15',
    'appium:platformVersion': '17.4',
    'appium:bundleId': 'cl.ipss.myapp.tareas',
    'appium:newCommandTimeout': 180,
  },
};

const perfilSeleccionado = process.env['PLATFORM'] || 'android-api34';

export const config = {
  runner: 'local',
  hostname: process.env['APPIUM_HOST'] || '127.0.0.1',
  port: Number(process.env['APPIUM_PORT'] || 4723),
  path: '/',
  specs: ['./e2e/appium/**/*.e2e.ts'],
  maxInstances: 1,
  capabilities: [perfilesEmulador[perfilSeleccionado] || perfilesEmulador['android-api34']],
  logLevel: 'info',
  waitforTimeout: 15000,
  connectionRetryTimeout: 120000,
  connectionRetryCount: 2,
  framework: 'mocha',
  reporters: ['spec'],
  mochaOpts: {
    ui: 'bdd',
    timeout: 90000,
  },
};
