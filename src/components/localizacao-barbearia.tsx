import { useState } from "react";
import { Copy, MapPin, Navigation, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { linksLocalizacao, origemPermiteMapa, type ModoRota } from "@/lib/localizacao";
import type { Barbearia } from "@/lib/tipos";

export function LocalizacaoBarbearia({ barbearia }: { barbearia: Pick<Barbearia, "nome" | "endereco" | "google_place_id"> }) {
  const [modo, setModo] = useState<ModoRota>("driving");
  const [abrir, setAbrir] = useState(false);
  const [erroMapa, setErroMapa] = useState(false);
  const [mapaPermitido, setMapaPermitido] = useState(false);
  if (!barbearia.endereco.trim()) return null;
  const links = linksLocalizacao(barbearia.endereco, barbearia.google_place_id, modo);
  const key = import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"];
  const mapUrl = key ? `https://www.google.com/maps/embed/v1/place?key=${key}&q=${encodeURIComponent(barbearia.google_place_id ? `place_id:${barbearia.google_place_id}` : barbearia.endereco)}&language=pt-BR` : null;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(barbearia.endereco); toast.success("Endereço copiado"); } catch { toast.error("Não foi possível copiar o endereço."); }
  };
  return <section aria-label="Localização do estabelecimento" className="mt-8 border-t border-border pt-6">
    <div className="flex items-center justify-between gap-3">
      <div><h2 className="flex items-center gap-2 font-display text-lg font-semibold"><MapPin className="h-5 w-5 text-brand" /> Como chegar</h2><p className="mt-1 text-sm text-muted-foreground break-words">{barbearia.endereco}</p></div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="icon" title="Copiar endereço" aria-label="Copiar endereço" onClick={copiar}><Copy className="h-4 w-4" /></Button>
        <Button variant="ghost" size="icon" title="Compartilhar localização" aria-label="Compartilhar localização" onClick={async () => {
          try { if (navigator.share) await navigator.share({ title: barbearia.nome, text: barbearia.endereco, url: links.mapa }); else { await navigator.clipboard.writeText(links.mapa); toast.success("Link da localização copiado"); } } catch (e) { if (!(e instanceof Error && e.name === "AbortError")) toast.error("Não foi possível compartilhar."); }
        }}><Share2 className="h-4 w-4" /></Button>
      </div>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <select aria-label="Como você vai chegar?" className="h-10 max-w-full rounded-md border border-input bg-background px-3 text-sm" value={modo} onChange={e => setModo(e.target.value as ModoRota)}>
        <option value="driving">De carro</option><option value="walking">A pé</option><option value="bicycling">De bicicleta</option><option value="transit">Transporte público</option>
      </select>
      <Button asChild><a href={links.google} target="_blank" rel="noopener noreferrer"><Navigation className="mr-2 h-4 w-4" /> Google Maps</a></Button>
      {modo === "driving" && <Button variant="outline" asChild><a href={links.waze} target="_blank" rel="noopener noreferrer">Waze</a></Button>}
      {modo !== "bicycling" && <Button variant="outline" asChild><a href={links.apple} target="_blank" rel="noopener noreferrer">Apple Maps</a></Button>}
      <Button variant="outline" onClick={() => {
        setMapaPermitido(origemPermiteMapa(window.location.href));
        setAbrir(v => !v);
      }} aria-expanded={abrir}>{abrir ? "Fechar mapa" : "Ver mapa"}</Button>
    </div>
    {abrir && <div className="mt-4">
      {mapUrl && mapaPermitido && !erroMapa ? <iframe title={`Mapa de ${barbearia.nome}`} src={mapUrl} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen onError={() => setErroMapa(true)} className="h-72 w-full rounded-lg border border-border sm:h-80" /> : <p role="status" className="rounded-lg bg-muted p-6 text-sm text-muted-foreground">{!mapaPermitido ? "O mapa integrado está disponível no site publicado. Você pode abrir a localização no Google Maps." : "Mapa indisponível. Abra a localização no Google Maps."}</p>}
    </div>}
    <p className="mt-3 text-xs text-muted-foreground"><a href="https://maps.google.com/help/terms_maps/" target="_blank" rel="noopener noreferrer" className="underline">Termos do Google Maps</a> · <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className="underline">Privacidade Google</a></p>
  </section>;
}