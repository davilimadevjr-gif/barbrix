# Mostrar Assinaturas, Pacotes, Cartões Presente e Fidelidade para o cliente

## O que o cliente vai ver (só quando o barbeiro ativar)
- **Página inicial da barbearia**: uma faixa "Planos e vantagens" logo abaixo dos serviços, com cartões de Assinaturas e Pacotes ativos (nome, descrição, preço, duração e serviços incluídos). Nada aparece se não houver plano ativo.
- **Nova aba "Planos"** no menu da barbearia (ao lado de Loja/Perfil), listando tudo em detalhe: Assinaturas, Pacotes, Cartão Presente e Fidelidade.
- **Botão "Quero este plano"** e **"Comprar cartão presente"**: abrem o WhatsApp da barbearia com mensagem pronta (a venda continua sendo registrada pelo barbeiro no painel, como hoje).
- **Cartão Presente**: aparece só se o barbeiro ligar "Vender cartão presente na minha página" (novo interruptor na tela Cartões Presente), com valores sugeridos.
- **Fidelidade**: selo "Ganhe 1 ponto por atendimento" no agendamento e no perfil, já respeitando o liga/desliga atual.
- **Ao agendar**: se o serviço escolhido faz parte de um plano, mostra a dica "Economize com o plano X".
- Visual nas cores atuais (off-white, carvão e âmbar), adaptado para celular.

## Privacidade
- O cliente nunca vê vendas, saldos, códigos de cartão, nomes de outros clientes ou comissões — só a vitrine dos planos ativos.

## Detalhes técnicos
- Migração incremental: `barbearias.cartao_presente_publico boolean default false` e `cartao_presente_valores numeric[] default '{50,100,150}'`.
- Estender `catalogo_publico(slug)` para devolver `planos` (apenas `clube_planos.ativo = true`, com serviços via `clube_plano_servicos`) e as flags de cartão presente/fidelidade. Sem novas políticas de SELECT público.
- Nova rota `src/routes/b.$slug.planos.tsx` com head() próprio; componente `VitrinePlanos` reutilizado na home.
- Interruptor no painel `painel.clube.presente.tsx`.
- Rodar `scripts/teste-isolamento.ts` e conferir no navegador com plano ativo e desativado.
