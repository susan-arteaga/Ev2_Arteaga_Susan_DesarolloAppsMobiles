/** Crea un almacenamiento Capacitor Preferences simulado en memoria para pruebas. */
export function crearPreferencesMock() {
  const datos: Record<string, string> = {};
  return {
    datos,
    get: vi.fn(async ({ key }: { key: string }) => ({ value: datos[key] ?? null })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => { datos[key] = value; }),
    remove: vi.fn(async ({ key }: { key: string }) => { delete datos[key]; }),
  };
}
