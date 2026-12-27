const CAMINHO_SW = "/sw.js";

function contextoBloqueado() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return true;
  const h = location.hostname;
  return (
    !import.meta.env.PROD ||
    window.top !== window.self ||
    new URLSearchParams(location.search).has("sw") ||
    h === "localhost"
  );
}

/** Registra o app instalável. Nunca roda em iframe nem em localhost. */
export async function registrarServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (contextoBloqueado()) {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs
          .filter((r) => r.active?.scriptURL.endsWith(CAMINHO_SW))
          .map((r) => r.unregister()),
      );
    }
    return null;
  }
  return navigator.serviceWorker.register(CAMINHO_SW, { scope: "/" });
}
