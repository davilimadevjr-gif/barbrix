# Botão "Baixar o app" sempre à mão

Hoje o app já pode ser instalado, mas o convite só aparece uma vez como aviso flutuante no painel; depois de fechado, some para sempre. Vamos criar lugares fixos para baixar.

## Onde vai aparecer
1. **Painel – menu "Mais" (celular)** e **menu lateral (computador)**: item fixo "Baixar o app".
2. **Página inicial do site**: botão "Baixar o app" no topo e no rodapé.
3. **Nova página "Baixar o app"** (endereço /instalar), aberta pelos botões acima:
   - Android/Chrome: botão "Instalar agora" que abre a instalação direto.
   - iPhone: passo a passo com ícones (Compartilhar → Adicionar à Tela de Início).
   - Computador: QR code para abrir no celular e instalar lá.
   - Se já estiver instalado: mensagem "O app já está instalado neste aparelho".
4. O aviso flutuante atual continua; ao fechar, ele indica que dá para baixar depois pelo menu.

## Observação
A instalação funciona no site publicado (barbrix.lovable.app), não dentro da pré-visualização do editor.

## Detalhes técnicos
- Extrair a captura do `beforeinstallprompt` de `src/components/instalar-app.tsx` para um hook compartilhado (`src/lib/instalar-app.ts`) guardando o evento globalmente, para o botão da página /instalar usá-lo.
- Nova rota `src/routes/instalar.tsx` (pública, com head/título próprio); QR code gerado no cliente apontando para a URL publicada.
- Itens de menu em `src/routes/painel.tsx` / navegação mobile e link na `src/routes/index.tsx`.
- Sem alterações no service worker nem no manifest existentes.
