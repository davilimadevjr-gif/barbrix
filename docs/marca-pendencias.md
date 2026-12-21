# Marca Marrqá — o que ainda falta trocar fora do código
Nome, logo (MQ), ícones do app e cores (fundo branco, detalhes pretos) já foram aplicados no código.
- Nome "Marrqá": página inicial (src/routes/index.tsx), títulos em __root.tsx e head() das rotas, cabeçalho/rodapé, manifest/PWA (public/manifest*), e-mails de autenticação.
- Logotipo e ícones (public/, favicon, ícones do PWA).
- Domínio barbrix.lovable.app e link "barbrix.com/b/" no cadastro inicial.
- Termos de uso e privacidade (src/routes/termos.tsx, privacidade.tsx).
- Modelos do WhatsApp `barbrix_*` (src/lib/whatsapp-modelos.ts): trocar nome exige nova aprovação da Meta em cada estabelecimento.
- Produtos e descrições da Stripe (planos Mensal/Pro).
- Página inicial ainda usa fotos e textos de barbearia como vitrine comercial.
- Nomes técnicos (tabelas barbearias/barbeiros, rota /b/slug) ficam como estão.

# Preparado, não implementado
- Salas/equipamentos: entrariam como recurso vinculado ao serviço, verificado pelo mesmo motor de agenda (restrição de sobreposição por recurso).
