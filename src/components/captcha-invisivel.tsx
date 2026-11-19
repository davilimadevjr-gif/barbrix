import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export interface CaptchaRef {
  obterToken: () => Promise<string>;
}

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  execute: (id: string) => void;
  reset: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** Captcha invisível (Cloudflare Turnstile). Sem chave configurada, não faz nada. */
export const CaptchaInvisivel = forwardRef<CaptchaRef, { siteKey: string }>(function Captcha(
  { siteKey },
  ref,
) {
  const el = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const espera = useRef<((t: string) => void) | null>(null);

  useEffect(() => {
    if (!siteKey) return;
    const montar = () => {
      if (!window.turnstile || !el.current || id.current) return;
      id.current = window.turnstile.render(el.current, {
        sitekey: siteKey,
        execution: "execute",
        appearance: "interaction-only",
        callback: (t: string) => espera.current?.(t),
        "error-callback": () => espera.current?.(""),
      });
    };
    if (window.turnstile) montar();
    else {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.onload = montar;
      document.head.appendChild(s);
    }
  }, [siteKey]);

  useImperativeHandle(ref, () => ({
    obterToken: () =>
      new Promise<string>((resolve) => {
        if (!siteKey || !window.turnstile || !id.current) return resolve("");
        const timer = setTimeout(() => resolve(""), 15000);
        espera.current = (t) => {
          clearTimeout(timer);
          resolve(t);
          window.turnstile?.reset(id.current!);
        };
        window.turnstile.execute(id.current);
      }),
  }));

  return <div ref={el} className="mt-3 flex justify-center" />;
});
