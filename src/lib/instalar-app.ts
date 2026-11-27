import { useEffect, useState } from "react";

export interface EventoInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

let eventoGuardado: EventoInstalacao | null = null;
const ouvintes = new Set<() => void>();
let iniciado = false;

function iniciar() {
  if (iniciado || typeof window === "undefined") return;
  iniciado = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    eventoGuardado = e as EventoInstalacao;
    ouvintes.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    eventoGuardado = null;
    ouvintes.forEach((f) => f());
  });
}

export function appInstalado() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/** Captura compartilhada do convite de instalação do navegador. */
export function useInstalarApp() {
  const [, setVersao] = useState(0);
  const [info, setInfo] = useState({ instalado: false, ios: false, celular: false, pronto: false });
  useEffect(() => {
    iniciar();
    const f = () => setVersao((v) => v + 1);
    ouvintes.add(f);
    const ua = navigator.userAgent;
    setInfo({
      instalado: appInstalado(),
      ios: /iphone|ipad|ipod/i.test(ua),
      celular: /android|iphone|ipad|ipod|mobile/i.test(ua),
      pronto: true,
    });
    return () => {
      ouvintes.delete(f);
    };
  }, []);
  return {
    ...info,
    evento: eventoGuardado,
    instalar: async () => {
      const ev = eventoGuardado;
      if (!ev) return false;
      await ev.prompt();
      const r = await ev.userChoice;
      eventoGuardado = null;
      ouvintes.forEach((f) => f());
      return r.outcome === "accepted";
    },
  };
}
