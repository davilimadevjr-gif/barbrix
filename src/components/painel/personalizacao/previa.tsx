import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LogoBarbearia } from "@/components/logo-barbearia";
import { IconesRedes } from "@/components/redes-sociais";
import { LocalizacaoBarbearia } from "@/components/localizacao-barbearia";
import type { RedesSociais } from "@/lib/redes";
import type { Barbeiro } from "@/lib/tipos";

type Form = { nome: string; logo: string; banner: string; endereco: string; google_place_id: string; localizacao_endereco: string };

/** Prévia ao vivo da página pública. */
export function PreviaPagina({ form, redesOk, barbeiros, largo }: { form: Form; redesOk: RedesSociais; barbeiros: Barbeiro[]; largo: boolean }) {
  return (
    <div className={`mx-auto transition-all ${largo ? "max-w-full" : "max-w-[360px]"}`}>
          <div className="overflow-hidden rounded-2xl border border-border">
            {form.banner ? (
              <img
                src={form.banner}
                alt="Banner do estabelecimento"
                loading="lazy"
                className="h-24 w-full object-cover"
              />
            ) : (
              <div className="h-24 w-full bg-muted" />
            )}
            <div className="relative z-10 -mt-8 px-5 pb-5">
              <LogoBarbearia logo={form.logo} nome={form.nome} className="h-14 w-14 rounded-2xl text-lg ring-4 ring-card" />
              <h3 className="mt-3 font-display text-xl font-bold">{form.nome}</h3>
              <p className="text-sm text-muted-foreground">{form.endereco}</p>
              <IconesRedes redes={redesOk} className="mt-3" />
              <LocalizacaoBarbearia barbearia={form} />
              <div className="mt-4 flex gap-3">
                {barbeiros.slice(0, largo ? 4 : 3).map((b) => (
                  <div key={b.id} className="min-w-0 flex-1 rounded-xl border border-border p-2 text-center">
                    {b.foto ? (
                      <img
                        src={b.foto}
                        alt={b.nome}
                        loading="lazy"
                        width={48}
                        height={48}
                        className="mx-auto h-12 w-12 rounded-full object-cover"
                      />
                    ) : (
                      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted text-sm font-semibold">
                        {b.nome.slice(0, 1)}
                      </span>
                    )}
                    <p className="mt-1.5 truncate text-xs font-medium">{b.nome}</p>
                    <p className="flex items-center justify-center gap-0.5 text-[11px] text-muted-foreground">
                      <Star className="h-3 w-3 fill-brand text-brand" /> {b.avaliacao}
                    </p>
                  </div>
                ))}
              </div>
              <Button className="mt-4 w-full rounded-full bg-brand text-brand-foreground hover:bg-brand/90">
                Agendar horário
              </Button>
            </div>
          </div>
    </div>
  );
}
