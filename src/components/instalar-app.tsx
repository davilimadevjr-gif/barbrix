import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstalarApp } from "@/lib/instalar-app";

/** Convite para instalar o app na tela inicial (Android e iOS). */
export function InstalarApp() {
  const { evento: ev, ios, instalado, instalar } = useInstalarApp();
  const [fechado, setFechado] = useState(false);
  const [noEditor, setNoEditor] = useState(true);
  useEffect(() => {
    setFechado(localStorage.getItem("barbrix-instalar-oculto") === "1");
    setNoEditor(window.top !== window.self);
  }, []);
  const evento = instalado || noEditor ? null : ev;
  const iosVisivel = ios && !instalado && !noEditor;

  if (fechado || (!evento && !iosVisivel)) return null;

  const esconder = () => {
    localStorage.setItem("barbrix-instalar-oculto", "1");
    setFechado(true);
  };

  return (
    <div className="fixed inset-x-3 bottom-20 z-50 md:bottom-3 flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-lg md:left-auto md:w-96">
      <img src="/icon-512.png" alt="" width={40} height={40} className="h-10 w-10 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Instalar o Marrqá</p>
        <p className="text-xs text-muted-foreground">
          {evento
            ? "Abre em tela cheia, como um aplicativo."
            : "Toque em Compartilhar e depois em “Adicionar à Tela de Início”."}
          {" "}Depois, também dá para baixar pelo menu.
        </p>
      </div>
      {evento ? (
        <Button
          size="sm"
          className="min-h-10 rounded-full"
          onClick={async () => {
            await instalar();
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
