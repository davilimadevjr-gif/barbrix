# Menu do painel no celular

Hoje, no celular, o menu aparece como uma faixa com rolagem lateral (barra de rolagem visível), e "Ver página pública" e "Sair" ocupam espaço fixo no topo.

## O que muda (só no celular; computador fica igual)
- **Topo compacto e fixo:** logo, nome, sino e um botão de menu (três linhas).
- **Barra inferior fixa** com os 4 atalhos mais usados: Início (Dashboard), Agenda, Clientes, Financeiro (ou Horários se Financeiro estiver desativado) + botão **"Mais"**.
- **"Mais" abre uma gaveta de baixo** com todos os demais itens em grade de ícones grandes (Horários, Equipe, Serviços, Produtos, Conversas/IA, Cartões, Comissões, Personalização, Assinatura), respeitando os módulos ativos, e no final "Ver página pública" e "Sair".
- Item atual destacado em âmbar; a gaveta fecha sozinha ao escolher.
- Sem barra de rolagem lateral; espaço extra no fim da página para o conteúdo não ficar atrás da barra.
- Aviso "Instalar app" reposicionado acima da barra inferior.

## Detalhes técnicos
- Apenas `src/routes/painel.tsx` (e ajuste de posição em `InstalarApp`); usa `Sheet` existente. Nenhuma mudança no banco.
- Validar com Playwright em 320, 394 e 768px e 1440px (desktop inalterado).
