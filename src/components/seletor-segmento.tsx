import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { CATEGORIAS, SEGMENTO_OUTRO, buscarSegmentos, termos } from "@/lib/segmentos";

/** Escolha do tipo de negócio: categoria → segmento, com busca e campo livre para "Outro". */
export function SeletorSegmento(props: {
  valor: string;
  outro: string;
  onChange: (segmento: string) => void;
  onOutro: (texto: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const atual = termos(props.valor);
  const [perfil, setPerfil] = useState(atual.perfil);
  const lista = useMemo(
    () => (busca.trim() ? buscarSegmentos(busca) : CATEGORIAS.find((c) => c.perfil === perfil)?.segmentos ?? []),
    [busca, perfil],
  );
  const sel = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
  return (
    <div className="space-y-2">
      <Input placeholder="Buscar: oficina, pet shop, pilates…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {!busca.trim() && (
        <select className={sel} aria-label="Categoria" value={perfil} onChange={(e) => setPerfil(e.target.value as typeof perfil)}>
          {CATEGORIAS.map((c) => <option key={c.perfil} value={c.perfil}>{c.categoria}</option>)}
        </select>
      )}
      <select className={sel} aria-label="Segmento" value={lista.some((x) => x.segmento === props.valor) ? props.valor : ""}
        onChange={(e) => { props.onChange(e.target.value); setBusca(""); setPerfil(termos(e.target.value).perfil); }}>
        <option value="" disabled>{lista.length ? `Atual: ${atual.rotulo}` : "Nenhum segmento encontrado"}</option>
        {lista.map((x) => <option key={x.segmento} value={x.segmento}>{x.rotulo}{busca.trim() ? ` · ${x.categoria}` : ""}</option>)}
      </select>
      {props.valor === SEGMENTO_OUTRO && (
        <Input maxLength={60} placeholder="Qual é o seu ramo de atuação?" value={props.outro} onChange={(e) => props.onOutro(e.target.value)} />
      )}
    </div>
  );
}
