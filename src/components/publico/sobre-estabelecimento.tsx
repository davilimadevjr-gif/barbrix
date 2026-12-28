import { useState } from "react";
import { Secao } from "./secao";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DIAS, agoraNo, semanaDe } from "@/lib/horario-funcionamento";
import { useTenant } from "@/lib/tenant";

/** Apresentação, fotos, equipe e horários. Cada bloco só aparece se houver dado cadastrado. */
export function SobreEstabelecimento() {
  const { barbearia, barbeiros, horarios } = useTenant();
  const [aberta, setAberta] = useState<string | null>(null);
  const semana = semanaDe(horarios);
  const fotos = barbearia.galeria ?? [];
  const equipe = barbeiros.filter((b) => b.ativo !== false);
  const hoje = agoraNo(barbearia.fuso ?? "America/Fortaleza").dia;

  return (
    <>
      {barbearia.descricao?.trim() && (
        <Secao titulo="Sobre">
          <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{barbearia.descricao}</p>
        </Secao>
      )}
      {fotos.length > 0 && (
        <Secao titulo="Fotos">
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {fotos.map((f, i) => (
              <li key={f}>
                <button type="button" onClick={() => setAberta(f)} aria-label={`Ampliar foto ${i + 1}`} className="block aspect-square w-full overflow-hidden rounded-xl bg-muted">
                  <img src={f} alt="" loading="lazy" className="h-full w-full object-cover transition hover:scale-105" />
                </button>
              </li>
            ))}
          </ul>
          <Dialog open={!!aberta} onOpenChange={(o) => !o && setAberta(null)}>
            <DialogContent className="max-w-2xl p-2 pt-12">
              <DialogTitle className="sr-only">Foto de {barbearia.nome}</DialogTitle>
              {aberta && <img src={aberta} alt={`Foto de ${barbearia.nome}`} className="max-h-[75vh] w-full rounded-lg object-contain" />}
            </DialogContent>
          </Dialog>
        </Secao>
      )}
      {equipe.length > 0 && (
        <Secao titulo="Equipe">
          <ul className="flex gap-4 overflow-x-auto pb-1">
            {equipe.map((b) => (
              <li key={b.id} className="w-20 shrink-0 text-center">
                {b.foto ? (
                  <img src={b.foto} alt="" loading="lazy" className="mx-auto h-16 w-16 rounded-full object-cover" />
                ) : (
                  <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-soft font-display font-semibold">{b.nome.slice(0, 2).toUpperCase()}</span>
                )}
                <p className="mt-1.5 truncate text-xs font-medium">{b.nome}</p>
              </li>
            ))}
          </ul>
        </Secao>
      )}
      {semana.some((d) => d.length > 0) && (
        <Secao titulo="Horário de funcionamento">
          <dl className="max-w-sm space-y-1 text-sm">
            {semana.map((turnos, dia) => (
              <div key={dia} className={`flex justify-between gap-4 ${dia === hoje ? "font-semibold" : "text-muted-foreground"}`}>
                <dt>{DIAS[dia]}</dt>
                <dd>{turnos.length ? turnos.map((t) => `${t.inicio}–${t.fim}`).join(", ") : "Fechado"}</dd>
              </div>
            ))}
          </dl>
        </Secao>
      )}
    </>
  );
}
