# Botão "Novo agendamento" escondido no celular

O botão redondo de "+" da Agenda fica atrás da barra inferior no celular.

## O que muda
- No celular, o botão sobe para ficar logo acima da barra inferior (respeitando a área segura do iPhone), sem cobrir "Mais".
- No computador continua no canto inferior direito, como hoje.
- Fica acima da barra (camada superior) para nunca ser coberto.

## Detalhes técnicos
- `src/routes/painel.agenda.tsx`: trocar `bottom-6 right-6 z-40` por `bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-50 md:bottom-6 md:right-6`.
- Validar em 394px e 1440px com Playwright.
