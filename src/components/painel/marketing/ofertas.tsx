import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, FormDialog } from "@/components/painel/form-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { bancoNovo } from "@/lib/opcoes-servicos";
import { descreverPromocao } from "@/lib/promocoes";
import { brl, dataBR } from "@/lib/tipos";
import { useTenant } from "@/lib/tenant";
import { conferir, Estado, useLista } from "./comum";

interface Oferta {
  id: string;
  nome?: string;
  codigo?: string;
  tipo: "percentual" | "valor";
  valor: number;
  ativa?: boolean;
  ativo?: boolean;
  servico_ids?: string[];
  dias_semana?: number[];
  hora_inicio?: string | null;
  hora_fim?: string | null;
  data_inicio?: string | null;
  data_fim?: string | null;
  minimo?: number;
  validade?: string | null;
  limite_usos?: number | null;
  limite_por_cliente?: number;
}
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const campo = "block text-sm font-medium";

export function Ofertas({ tipo }: { tipo: "promocoes" | "cupons" }) {
  const { barbearia, servicos } = useTenant();
  const q = useLista<Oferta>(tipo, "created_at");
  const promo = tipo === "promocoes";
  const [novo, setNovo] = useState(false);
  const [excluir, setExcluir] = useState<Oferta | null>(null);
  const [dias, setDias] = useState<number[]>([]);
  const [quais, setQuais] = useState<string[]>([]);
  const alternar = <T,>(lista: T[], v: T) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);
  const nomes = (ids: string[] = []) => servicos.filter((s) => ids.includes(s.id)).map((s) => s.nome);

  const salvar = async (f: FormData) => {
    const texto = (k: string) => String(f.get(k) ?? "").trim() || null;
    const numero = (k: string) => (texto(k) === null ? null : Number(texto(k)!.replace(",", ".")));
    const comum = { barbearia_id: barbearia.id, tipo: texto("tipo"), valor: numero("valor") };
    const linha = promo
      ? { ...comum, nome: texto("nome"), servico_ids: quais, dias_semana: dias, hora_inicio: texto("hora_inicio"), hora_fim: texto("hora_fim"), data_inicio: texto("data_inicio"), data_fim: texto("data_fim") }
      : { ...comum, codigo: (texto("codigo") ?? "").toUpperCase().replace(/\s/g, ""), minimo: numero("minimo") ?? 0, validade: texto("validade"), limite_usos: numero("limite_usos"), limite_por_cliente: numero("limite_por_cliente") ?? 1 };
    const { error } = await bancoNovo.from(tipo).insert(linha);
    if (!conferir(error)) return;
    await q.recarregar();
    setNovo(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{promo ? "Entram sozinhas na reserva online. Vale o maior desconto entre promoção e cupom." : "O cliente digita o código ao reservar pelo site."}</p>
        <Button className="rounded-full" onClick={() => { setDias([]); setQuais([]); setNovo(true); }}><Plus className="mr-1.5 h-4 w-4" /> {promo ? "Nova promoção" : "Novo cupom"}</Button>
      </div>
      <Estado q={q} vazio={promo ? "Nenhuma promoção ainda." : "Nenhum cupom ainda."} />
      <ul className="space-y-2">
        {q.data?.map((o) => {
          const ligada = promo ? o.ativa : o.ativo;
          return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0">
                <p className="font-medium">{promo ? o.nome : o.codigo}</p>
                <p className="text-sm text-muted-foreground">
                  {promo
                    ? descreverPromocao({ ...o, servicos: nomes(o.servico_ids), dias_semana: o.dias_semana ?? [], hora_inicio: o.hora_inicio ?? null, hora_fim: o.hora_fim ?? null, data_fim: o.data_fim ?? null })
                    : [o.tipo === "percentual" ? `${Number(o.valor)}%` : brl(Number(o.valor)), Number(o.minimo) > 0 ? `a partir de ${brl(Number(o.minimo))}` : "", o.validade ? `até ${dataBR(o.validade)}` : "", o.limite_usos ? `${o.limite_usos} usos no total` : ""].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={!!ligada} onCheckedChange={async (c) => { const { error } = await bancoNovo.from(tipo).update(promo ? { ativa: c === true } : { ativo: c === true }).eq("id", o.id); if (conferir(error)) await q.recarregar(); }} />
                  Ativa
                </label>
                <Button size="icon" variant="ghost" aria-label={`Excluir ${o.nome ?? o.codigo}`} onClick={() => setExcluir(o)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </li>
          );
        })}
      </ul>

      <FormDialog open={novo} onOpenChange={setNovo} titulo={promo ? "Nova promoção" : "Novo cupom"} onSubmit={salvar}>
        {promo
          ? <label className={campo}>Nome<Input name="nome" required minLength={2} maxLength={60} placeholder="Terça do corte" className="mt-1" /></label>
          : <label className={campo}>Código<Input name="codigo" required pattern="[A-Za-z0-9]{3,20}" maxLength={20} placeholder="BEMVINDO" className="mt-1 uppercase" /></label>}
        <div className="grid grid-cols-2 gap-3">
          <label className={campo}>Desconto em<select name="tipo" className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="percentual">Percentual (%)</option><option value="valor">Valor (R$)</option></select></label>
          <label className={campo}>Quanto<Input name="valor" required type="number" min="0.01" step="0.01" className="mt-1" /></label>
        </div>
        {promo ? (
          <>
            <fieldset><legend className={campo}>Dias <span className="font-normal text-muted-foreground">(nenhum = todos)</span></legend>
              <div className="mt-1 flex flex-wrap gap-2">{DIAS.map((d, i) => <button key={d} type="button" aria-pressed={dias.includes(i)} onClick={() => setDias(alternar(dias, i))} className={`min-h-10 rounded-full border px-3 text-sm ${dias.includes(i) ? "border-foreground bg-foreground text-background" : "border-border"}`}>{d}</button>)}</div>
            </fieldset>
            <fieldset><legend className={campo}>Serviços <span className="font-normal text-muted-foreground">(nenhum = todos)</span></legend>
              <div className="mt-1 grid gap-2 sm:grid-cols-2">{servicos.map((s) => <label key={s.id} className="flex items-center gap-2 text-sm"><Checkbox checked={quais.includes(s.id)} onCheckedChange={() => setQuais(alternar(quais, s.id))} />{s.nome}</label>)}</div>
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <label className={campo}>Das<Input name="hora_inicio" type="time" className="mt-1" /></label>
              <label className={campo}>Até<Input name="hora_fim" type="time" className="mt-1" /></label>
              <label className={campo}>Começa em<Input name="data_inicio" type="date" className="mt-1" /></label>
              <label className={campo}>Termina em<Input name="data_fim" type="date" className="mt-1" /></label>
            </div>
            <p className="text-xs text-muted-foreground">Dias e horários são os do atendimento, não os da reserva.</p>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <label className={campo}>Valor mínimo (R$)<Input name="minimo" type="number" min="0" step="0.01" className="mt-1" /></label>
            <label className={campo}>Válido até<Input name="validade" type="date" className="mt-1" /></label>
            <label className={campo}>Usos no total<Input name="limite_usos" type="number" min="1" step="1" placeholder="Sem limite" className="mt-1" /></label>
            <label className={campo}>Por cliente<Input name="limite_por_cliente" type="number" min="1" step="1" defaultValue={1} className="mt-1" /></label>
          </div>
        )}
      </FormDialog>
      <ConfirmDialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)} titulo={promo ? "Excluir promoção?" : "Excluir cupom?"}
        descricao="Reservas já feitas mantêm o desconto." onConfirm={async () => { const { error } = await bancoNovo.from(tipo).delete().eq("id", excluir!.id); if (conferir(error)) await q.recarregar(); setExcluir(null); }} />
    </div>
  );
}
