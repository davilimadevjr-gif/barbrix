# Melhorias de UX/UI na área do cliente

Foco: página pública do estabelecimento (Agendar, Loja, Produto, Planos, Perfil). Sem mudar regras de agenda, preços ou banco.

## 1. Navegação e estrutura (prioridade alta)
- Menu fixo no celular: barra inferior com Agendar, Loja, Planos e Perfil sempre visível ao rolar (hoje o menu fica só no topo).
- Corrigir a aba "Loja" que não fica destacada na página de cada produto.
- Cabeçalho compacto ao rolar (logo + nome + botão "Agendar").
- Localização e mapa só na aba Agendar/Perfil, não repetidos em todas as páginas.

## 2. Agendamento mais rápido
- Indicador de etapas (Serviço → Profissional → Horário → Seus dados) com botão "Voltar".
- Resumo fixo no rodapé com serviço, horário e total + botão "Confirmar".
- Horários agrupados em Manhã / Tarde / Noite e atalho "próximo horário livre".
- Lembrar nome e WhatsApp do cliente neste aparelho para o próximo agendamento.
- Tela de sucesso caprichada: "Adicionar à agenda", "Como chegar", "Compartilhar", "Remarcar/cancelar".

## 3. Loja e produto
- Botão de carrinho flutuante com quantidade e total.
- Animação curta ao adicionar ao carrinho e aviso discreto.
- Galeria do produto com deslizar no celular e zoom ao tocar.

## 4. Perfil do cliente
- Perfil hoje está quase vazio: mostrar próximos agendamentos, histórico, pontos de fidelidade (se ativa) e planos ativos, buscando pelo WhatsApp com confirmação.
  - Observação: isso exige uma consulta segura nova (código por WhatsApp). Fica como etapa separada, só com sua aprovação.

## 5. Acabamento visual
- Esqueletos de carregamento no lugar de telas vazias.
- Estados vazios com ilustração e ação ("Nenhum produto nesta categoria — ver todos").
- Botões com área de toque maior (mín. 44px), foco visível e contraste revisado.
- Transições suaves entre abas.

## Ordem sugerida
1 → 2 → 3 → 5 (só tela) e depois 4 (envolve servidor).

## Detalhes técnicos
- Arquivos: `b.$slug.tsx`, `b.$slug.index.tsx`, `b.$slug.loja.tsx`, `b.$slug.produto.$produtoId.tsx`, `b.$slug.perfil.tsx`.
- Aba Loja ativa em produto: `activeOptions` incluindo rota filha ou checar `useMatchRoute`.
- Dados do cliente lembrados em `localStorage` lido em `useEffect` (sem erro de hidratação).
- Verificação com Playwright em 320/394/430px e desktop.
