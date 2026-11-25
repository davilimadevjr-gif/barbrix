# Página inicial: números reais e novas melhorias

Os depoimentos ficam como estão, conforme você pediu.

## Números reais
- Sai o "4.9 de 320 estabelecimentos" do topo, que é inventado.
- O cartão "Hoje: 12 agendamentos / + R$ 380 em produtos" passa a ser um cartão real do **Exclusive Studio**: agendamentos feitos, clientes atendidos e profissionais, com os números atualizados automaticamente (hoje são 12, 6 e 3).
- A faixa de números mantém os benefícios (24h, lembretes, 1 link, R$ 0 de setup), que não dependem de dados de clientes.

## Melhorias sugeridas
1. **"Ver demo" de verdade:** os botões apontam hoje para uma página de exemplo antiga. Vou apontar para a página do Exclusive Studio.
2. **Simulador de economia:** você informa os atendimentos por mês e o preço médio. A página mostra quanto custam as faltas e quanto os lembretes podem recuperar, como estimativa e com o aviso.
3. **Como funciona em 3 passos:** cadastrar, personalizar e compartilhar o link, com uma linha que se preenche ao rolar a página.
4. **Comparação "antes × depois":** caderno e WhatsApp lotado contra uma agenda organizada, com um controle deslizante para comparar.
5. **Menu do celular:** um botão ☰ com Diferenciais, Planos, FAQ e Contato. Hoje esses links somem no celular.
6. **Barra de progresso de leitura** fina no topo e botão "voltar ao topo".
7. **Perguntas frequentes** com mais respostas: Pix, quantos profissionais, se dá para trocar de plano.
8. **Desempenho:** a imagem principal carrega mais rápido e as animações só rodam quando aparecem na tela.

## Detalhes técnicos
- Nova função pública no banco, `estatisticas_vitrine(slug)`. Ela retorna apenas contagens (agendamentos, clientes atendidos e profissionais ativos), sem dados pessoais, e é liberada para visitantes. A página inicial a lê no servidor.
- O slug da vitrine fica numa constante em `src/routes/index.tsx`.
- Os componentes novos ficam em `src/components/home/interativos.tsx`.
- Conferir em 394 e 1440 px.
