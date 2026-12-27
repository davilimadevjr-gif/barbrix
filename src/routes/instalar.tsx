import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Download, Share, SquarePlus, Smartphone, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInstalarApp } from "@/lib/instalar-app";

export const Route = createFileRoute("/instalar")({
  head: () => ({
    meta: [
      { title: "Baixar o app Marrqá" },
      { name: "description", content: "Instale o Marrqá no seu celular e abra direto da tela inicial, como um aplicativo." },
    ],
  }),
  component: PaginaInstalar,
});

const URL_APP = `${import.meta.env["VITE_APP_URL"]}/instalar`;

function PaginaInstalar() {
  const { instalado, ios, celular, pronto, evento, instalar } = useInstalarApp();
  const [feito, setFeito] = useState(false);
  const [noEditor, setNoEditor] = useState(false);
  useEffect(() => setNoEditor(window.top !== window.self), []);

  return (
    <div className="min-h-screen bg-background px-5 py-8 text-foreground">
      <div className="mx-auto max-w-lg">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Voltar
        </Link>
        <div className="mt-6 flex items-center gap-4">
          <img src="/icon-512.png" alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-2xl" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold">Baixar o app Marrqá</h1>
            <p className="text-sm text-muted-foreground">Abre direto da tela inicial, em tela cheia, como um aplicativo.</p>
          </div>
        </div>

        <div className="mt-8 rounded-3xl border border-border bg-card p-6">
          {!pronto ? null : instalado || feito ? (
            <p className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-5 w-5 text-green-600" /> O app já está instalado neste aparelho.
            </p>
          ) : evento ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">É só tocar no botão e confirmar.</p>
              <Button size="lg" className="w-full rounded-full" onClick={async () => setFeito(await instalar())}>
                <Download className="mr-2 h-5 w-5" /> Instalar agora
              </Button>
            </div>
          ) : ios ? (
            <ol className="space-y-4 text-sm">
              <li className="flex gap-3"><Passo n={1} /> <span>Abra esta página no <b>Safari</b>.</span></li>
              <li className="flex gap-3"><Passo n={2} /> <span>Toque em <b>Compartilhar</b> <Share className="inline h-4 w-4" /> na barra de baixo.</span></li>
              <li className="flex gap-3"><Passo n={3} /> <span>Escolha <b>Adicionar à Tela de Início</b> <SquarePlus className="inline h-4 w-4" /> e toque em Adicionar.</span></li>
            </ol>
          ) : celular ? (
            <ol className="space-y-4 text-sm">
              <li className="flex gap-3"><Passo n={1} /> <span>Abra esta página no <b>Chrome</b>.</span></li>
              <li className="flex gap-3"><Passo n={2} /> <span>Toque nos <b>três pontinhos ⋮</b> no canto de cima.</span></li>
              <li className="flex gap-3"><Passo n={3} /> <span>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</span></li>
            </ol>
          ) : (
            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
              <div className="shrink-0 rounded-2xl bg-white p-3">
                <QRCodeSVG value={URL_APP} size={148} />
              </div>
              <div className="min-w-0 space-y-2 text-sm">
                <p className="flex items-center gap-2 font-medium"><Smartphone className="h-4 w-4" /> Aponte a câmera do celular</p>
                <p className="text-muted-foreground">O celular abre esta página e mostra como instalar. No computador, você também pode usar o ícone de instalar na barra de endereço do Chrome.</p>
              </div>
            </div>
          )}
          {noEditor && (
            <p className="mt-4 text-xs text-muted-foreground">A instalação funciona no site publicado, fora do editor.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function Passo({ n }: { n: number }) {
  return <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{n}</span>;
}
