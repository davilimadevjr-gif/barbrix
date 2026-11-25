import { useCallback, useEffect, useState } from "react";

/** Carrinho da loja pública guardado no navegador por estabelecimento (sobrevive à troca de página). */
export function useCarrinhoLoja(slug: string) {
  const chave = `operah:carrinho:${slug}`;
  const [carrinho, setCarrinho] = useState<Record<string, number>>({});
  useEffect(() => {
    try {
      const v = sessionStorage.getItem(chave);
      if (v) setCarrinho(JSON.parse(v) as Record<string, number>);
    } catch { /* ignora */ }
    const ouvir = (e: Event) => {
      const d = (e as CustomEvent<{ chave: string; carrinho: Record<string, number> }>).detail;
      if (d?.chave === chave) setCarrinho(d.carrinho);
    };
    window.addEventListener("operah:carrinho", ouvir);
    return () => window.removeEventListener("operah:carrinho", ouvir);
  }, [chave]);
  const salvar = useCallback((novo: Record<string, number>) => {
    setCarrinho(novo);
    try { sessionStorage.setItem(chave, JSON.stringify(novo)); } catch { /* ignora */ }
    avisar(chave, novo);
  }, [chave]);
  const add = useCallback((id: string, delta: number, max = Infinity) => {
    setCarrinho((c) => {
      const q = Math.min(max, (c[id] ?? 0) + delta);
      const novo = { ...c };
      if (q <= 0) delete novo[id]; else novo[id] = q;
      try { sessionStorage.setItem(chave, JSON.stringify(novo)); } catch { /* ignora */ }
      queueMicrotask(() => avisar(chave, novo));
      return novo;
    });
  }, [chave]);
  return { carrinho, add, limpar: () => salvar({}) };
}

function avisar(chave: string, carrinho: Record<string, number>) {
  window.dispatchEvent(new CustomEvent("operah:carrinho", { detail: { chave, carrinho } }));
}
