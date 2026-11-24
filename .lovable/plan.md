# Renomear Barbrix para Operah + nova foto da página inicial

## O que muda para você
1. **Nome em todo o sistema**: todo texto visível "Barbrix" vira "Operah" — página inicial, login/cadastro, painel (títulos das abas do navegador), página pública do estabelecimento, Termos, Privacidade, app instalável (PWA), notificações push, convite de calendário (.ics), mensagens da IA e do WhatsApp que citam o nome.
2. **Logo em texto**: onde aparece a marca escrita "Barbrix", passa a "Operah" (mesmo estilo visual atual).
3. **Nova foto da página inicial**: trocar a foto da barbearia por uma imagem gerada de um espaço de beleza e bem-estar multi-segmento (ambiente claro, cadeira de salão, bancada de manicure, maca de estética ao fundo), mantendo o mesmo enquadramento, cantos arredondados e o cartão "Hoje · 12 agendamentos" por cima. Textos da página inicial que citam só barbearia ("corte", "pomada", depoimento "Corte Alto") ficam gerais para beleza e bem-estar.
4. **E-mail de contato e endereço do link público** mostrados na tela (`barbrix.com/b/...`, `contato@barbrix.com.br`) passam a `operah.com/b/...` e `contato@operah.com.br` — são só textos de exibição.

## O que NÃO muda (para não quebrar nada)
- **Endereço real do app** `barbrix.lovable.app`: continua igual. Trocar o endereço quebraria o webhook do WhatsApp na Meta e links já enviados. Se quiser, depois conectamos um domínio próprio Operah.
- **Modelos do WhatsApp** (`barbrix_lembrete`, etc.): o nome técnico fica; renomear exigiria nova aprovação da Meta em cada estabelecimento. O texto deles (que diz "Barbrix" no exemplo) também fica até você decidir reenviar para aprovação.
- **Produtos da Stripe**, chaves internas salvas no navegador e nomes técnicos no código: ficam, são invisíveis para o cliente e trocar faria assinantes perderem vínculo.
- Banco de dados, regras e dados: nada muda.

## Detalhes técnicos
- Substituir "Barbrix" apenas em strings/JSX visíveis em ~35 arquivos de `src/`, `public/push-sw.js` (título da notificação) e `vite.config.ts` (manifest PWA: name/short_name).
- Preservar identificadores `barbrix_*`, `barbrix:`, `barbrix-`, metadata Stripe `barbrix`, hash `barbrix:${valor}` (mudar invalidaria limites anti-abuso), URLs `barbrix.lovable.app`.
- Gerar nova imagem com o CLI de imagens e trocar o import `@/assets/hero-barbearia.jpg` em `src/routes/index.tsx` (novo arquivo `hero-beleza.jpg`).
- Atualizar `head()` de rotas com o novo nome; atualizar `docs/marca-pendencias.md` (marcar o que foi feito, listar o que restou: modelos WhatsApp, Stripe, domínio).
- Validação: busca final por "Barbrix" visível, build e conferência da página inicial no navegador.
