import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EventoInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

/** Convite para instalar o app na tela inicial (Android e iOS). */
export function InstalarApp() {
  const [evento, setEvento] = useState<EventoInstalacao | null>(null);
  const [iosVisivel, setIosVisivel] = useState(false);
  const [fechado, setFechado] = useState(false);

  useEffect(() => {
    if (localStorage.getItem("barbrix-instalar-oculto") === "1") {
      setFechado(true);
      return;
    }
    const instalado =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (instalado || window.top !== window.self) return;

    const aoDisparar = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalacao);
    };
    window.addEventListener("beforeinstallprompt", aoDisparar);

    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (ios) setIosVisivel(true);

    return () => window.removeEventListener("beforeinstallprompt", aoDisparar);
  }, []);

  if (fechado || (!evento && !iosVisivel)) return null;

  const esconder = () => {
    localStorage.setItem("barbrix-instalar-oculto", "1");
    setFechado(true);
  };

  return (
    <div className="fixed inset-x-3 bottom-20 z-50 md:bottom-3 flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-lg md:left-auto md:w-96">
      <img src="/icon-512.png" alt="" width={40} height={40} className="h-10 w-10 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Instalar o Operah</p>
        <p className="text-xs text-muted-foreground">
          {evento
            ? "Abre em tela cheia, como um aplicativo."
            : "Toque em Compartilhar e depois em “Adicionar à Tela de Início”."}
        </p>
      </div>
      {evento ? (
        <Button
          size="sm"
          className="min-h-10 rounded-full"
          onClick={async () => {
            await evento.prompt();
            await evento.userChoice;
            esconder();
          }}
        >
          <Download className="mr-1.5 h-4 w-4" /> Instalar
        </Button>
      ) : (
        <Share className="h-5 w-5 text-muted-foreground" />
      )}
      <button type="button" aria-label="Fechar" onClick={esconder} className="p-1">
        <X className="h-4 w-4 text-muted-foreground" />
      </button>
    </div>
  );
}
