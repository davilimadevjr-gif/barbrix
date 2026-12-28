# Marrqá x Booksy: levantamento, matriz, arquitetura e progresso

Pesquisa em 28/12/2026. O Booksy é referência de produto; marca, textos e layout do Marrqá são próprios.

## Fontes lidas
biz.booksy.com: `/pt-br/recursos`, `/pt-br/recursos/agenda-online`, `/pt-br/recursos/ferramentas-de-marketing`, `/en-us/features`, `/features/{payments,no-show-protection,marketing-tools,boost,team-management,digital-loyalty-cards}`.
Não lidas: central de ajuda, app do cliente, subpáginas de relatórios, agenda, clientes, recepcionista de IA e marketplace. O que depende delas não foi presumido.

## Matriz

Legenda: **JÁ** (tem tela e persistência no código; não validado na tela), **PARCIAL**, **NÃO**, **N/A**.
Cada linha do Booksy traz o que ele faz e as regras publicadas; "Dados e dependências" diz como entra no Marrqá.

### Agenda e reserva
| Recurso (quem usa) | Booksy | Marrqá | Dados e dependências / como fazer |
|---|---|---|---|
| Reserva online 24h (cliente) | antecedência mínima configurável | JÁ (quebrada em produção por falta de `AGENDA_TOKEN_SECRET`) | `criar_agendamento` |
| Aprovação manual (dono) | nada entra sem confirmar | PARCIAL: entra como pendente; falta opção de confirmar sozinho | coluna em `barbearias` |
| Reagendar e cancelar (cliente) | prazo definido pelo negócio | JÁ, por link assinado | |
| Visão dia/semana/mês, arrastar (equipe) | cores por serviço | JÁ | |
| Bloqueios, folgas, horários por profissional | | JÁ | `bloqueios`, `folgas`, `barbeiro_horarios` |
| Tempo de margem depois do serviço | antes e depois | PARCIAL: só depois (`margem_min`; com vários serviços vale a maior) | preparação antes não foi feita |
| Tempo de processamento (atende outro durante a química) | | NÃO | motor `_horarios_livres` |
| Vários serviços numa reserva / combos | bloqueia o tempo somado | JÁ (fase 2, não publicada) | `agendamento_itens`, `combo_itens` |
| Vários profissionais no mesmo serviço | | NÃO: um profissional faz todos os serviços da reserva | |
| Vários clientes no mesmo horário | limite por serviço | NÃO | restrição de exclusão atual impede |
| Recorrência (equipe) | clientes fiéis | NÃO | série em `agendamentos` |
| Lista de espera (cliente) | avisa quando abre vaga | NÃO | nova tabela; precisa de envio configurado |
| Recursos (salas, cadeiras) | evita conflito | NÃO | nova tabela |
| Histórico de alterações | | JÁ (fase 1, não publicada) | `agendamento_historico` |
| Importar calendário Google/Apple | | NÃO (há exportação .ics) | OAuth |

### Clientes
| Recurso | Booksy | Marrqá | Como |
|---|---|---|---|
| Ficha, histórico, gastos | busca a partir da agenda | JÁ | `clientes`, `clientes_metricas` |
| Observações internas | notas e fotos | JÁ (fase 1, não publicada) | `clientes.observacoes`; `agendamentos.nota_interna` |
| Tags | filtrar e segmentar | JÁ (fase 1, não publicada) | `clientes.tags` |
| Bloquear da reserva online | | JÁ (fase 1, não publicada) | `clientes.bloqueado_online` |
| Cliente de confiança | dispensa sinal | N/A até haver pagamento online | |
| Formulários e termos na reserva | ficam na ficha | NÃO | campos por estabelecimento + respostas |
| Importar planilha | cria fichas | NÃO (só exporta) | |
| Conta do cliente, "minhas reservas", reservar para terceiros | app gratuito | PARCIAL (fase 3, não publicada): entrada por código no WhatsApp, próximas e histórico; reservar para terceiros não | `cliente_codigos`, `reservas_do_cliente` |

### Equipe e serviços
| Recurso | Booksy | Marrqá | Como |
|---|---|---|---|
| Profissionais, serviços de cada um, preço por profissional | variantes por profissional | JÁ | `barbeiro_servicos` |
| Permissões (5 níveis) | | PARCIAL (fase 4, não publicada): dono e profissional com 4 permissões; sem recepção ou gerente | `equipe_acessos` |
| Comissões | por profissional e tipo de venda | JÁ (fase 4, não publicada): profissional, produto e serviço | `comissao_servicos` |
| Desempenho por profissional | receita, retenção, ticket | JÁ (fase 1, não publicada) (receita, atendimentos, ticket) | |
| Metas | não confirmado nas páginas lidas | JÁ (fase 4, não publicada): mensais por profissional | `metas` |
| Categorias, ativar/desativar, descrição, disponível online | | JÁ (fase 2, não publicada); imagem do serviço NÃO | `servico_categorias`, colunas em `servicos` |
| Variantes de duração/preço, adicionais | | JÁ (fase 2, não publicada) | `servico_variacoes`, `adicionais` |

### Marketing e fidelização
| Recurso | Booksy | Marrqá | Como |
|---|---|---|---|
| Fidelidade por selos | selos, mínimo por visita | JÁ (pontos e recompensa; sem mínimo) | |
| Cartão-presente | venda online | PARCIAL: emissão e uso no balcão | gateway para venda online |
| Pacotes e assinaturas do cliente | preço e serviços | JÁ (cobrança manual) | `clube_*` |
| Aniversário, retorno, reativação, pós-atendimento | modelos prontos | JÁ (só WhatsApp; respeita opt-out) | `automacoes` |
| Disparo em massa e segmentos | SMS e e-mail | JÁ (só WhatsApp) | `campanhas` |
| Flash Sale, Happy Hour, última hora, cupons | desconto por período/horário | JÁ (só na reserva pelo site; sem regra de última hora) | `promocoes`, `cupons` |
| Indicação | não confirmado | NÃO | |
| Avaliações com foto | pedidas automaticamente | PARCIAL: sem foto e sem pedido automático | `avaliacoes`, só de quem foi atendido |
| Boost no marketplace (30% da 1ª visita) | | N/A | o Marrqá não tem marketplace |

### Dinheiro e relatórios
| Recurso | Booksy | Marrqá | Como |
|---|---|---|---|
| Receitas, despesas, forma de pagamento, comissões, exportar | | JÁ (registro manual) | `fin_relatorio`, `despesas` |
| Fechamento de caixa | entradas e saídas do dia | JÁ | `caixa_sessoes` |
| Pendentes (concluído sem pagamento) | | JÁ (fase 1, não publicada) | |
| Indicadores: faltas, cancelamentos, novos x recorrentes, ocupação, horários de pico, comparação | 16 relatórios | JÁ (fase 1, não publicada) | `relatorio_negocio` |
| Estoque com alerta | | JÁ | `produtos.estoque_minimo` |
| Cartão, sinal, taxa de falta, gorjeta | exige processador | N/A agora; arquitetura futura abaixo | |

### Perfil público, comunicação e plataforma
| Recurso | Booksy | Marrqá | Como |
|---|---|---|---|
| Página com logo, capa, serviços, equipe, loja | | JÁ | |
| Galeria e descrição do negócio | portfólio | JÁ (fase 3, não publicada) | `barbearias.galeria`, `descricao` |
| SEO por estabelecimento | | PARCIAL: título e descrição | imagem, canonical, dados estruturados, sitemap |
| Botão de reserva (Instagram, Google, QR, widget) | | PARCIAL: link | QR e widget são simples; Google exige parceria |
| Confirmação e lembretes | push e SMS | PARCIAL: WhatsApp por QR; sem e-mail | SMTP |
| Aviso de cancelamento/remarcação ao cliente | | NÃO | fila do worker |
| Histórico de envios e falhas | | JÁ (`automacao_envios`, `lembretes`) | |
| Recepcionista por telefone, busca por IA | | N/A / NÃO | o Marrqá tem atendente por WhatsApp |
| Superadmin: estabelecimentos, usuários, bloqueio, uso de IA | | JÁ | |
| Superadmin: editar planos e limites, logs, erros, métricas gerais | | JÁ (sem preços e sem erros do servidor web) | painel adm |

## Arquitetura

- **Manter:** regras no banco (funções `SECURITY DEFINER` + RLS), server functions só onde há segredo, um tenant por `barbearia_id`.
- **Toda função nova:** `REVOKE ALL ... FROM PUBLIC, anon, authenticated` e depois `GRANT` explícito. Há teste que confere.
- **Itens de agendamento** (vários serviços, variantes, adicionais, combos): `agendamento_itens` com `agendamentos` mantendo início, fim e total. Migração aditiva; o motor passa a somar durações.
- **Permissões:** papel por vínculo (`dono`, `gerente`, `profissional`, `recepção`) numa função `pode(barbearia, acao)` que substitui `owns_barbearia` aos poucos.
- **Pagamentos futuros:** tabela `pagamentos` (agendamento, valor, forma, origem `manual` ou provedor, id externo). Hoje só `manual`. Nenhuma cobrança é simulada.
- **Design:** componentes de `components/ui` e tokens de `styles.css`; mobile primeiro. A revisão visual completa vem na fase 3, com capturas para aprovação.

## Progresso

- [x] Pesquisa, matriz e arquitetura
- [x] **Fase 1** (branch `feat/plataforma-fase-1`, sem publicar): funções abertas fechadas, segredo da agenda no `.env`, lembrete após remarcação, histórico, nota interna, observações/etiquetas/bloqueio de cliente, novos x recorrentes e a receber.

  Regras novas: cliente bloqueado não reserva pelo site nem pelo atendente (a equipe continua marcando); o histórico é gravado pelo banco e só o dono lê; "a receber" é atendimento concluído sem forma de pagamento.

  Testes: `bun x vitest run scripts/banco-plataforma.test.ts` (banco em memória). Telas conferidas com backend simulado, **não** contra Supabase real.

  Falta antes de publicar: aplicar a migração 0038 no banco (com backup) **antes** do código novo; criar `AGENDA_TOKEN_SECRET` no `.env` da VPS se estiver vazio.
- [ ] Pendências da auditoria fora desta fase: backup externo, resposta do WhatsApp perdida quando o envio falha, tipos de arquivo no bucket `midia`, SMTP
- [x] **Fase 2** (mesma branch, sem publicar): categorias com ordem, descrição, ativo e online, variações, adicionais, combos e vários serviços por reserva (site e painel).

  Regras novas: até 5 serviços por reserva, feitos pelo mesmo profissional; duração = soma + a maior limpeza; variação tem preço próprio e ignora o preço do profissional; combo tem preço e duração digitados; remarcar mantém a duração reservada; serviço "só no balcão" some do site e do atendente; profissional inativo deixa de receber horários.

  Limites: o atendente de IA marca um serviço por vez, sem variação; um agendamento já feito não permite trocar os serviços; fidelidade e clube contam o primeiro serviço; margem antes do atendimento e imagem por serviço não foram feitas.

  Testes: `bun x vitest run scripts/banco scripts/itens`. Telas conferidas com backend simulado: reserva, serviços e novo agendamento. Aplicar 0038 e 0039 antes do código.
- [x] **Fase 3** (mesma branch, sem publicar): padrões em `design-system.md`; página pública com aberto/fechado, sobre, galeria, equipe e horários; conta do cliente por código no WhatsApp, com próximas reservas, histórico e "agendar de novo".

  Regras: o código tem 6 dígitos, vale 10 minutos, uma vez, com 5 tentativas; um pedido por minuto, 5 por hora por número, 10 por hora por endereço e 30 envios por hora por estabelecimento; a tela não diz se o número é cliente; a sessão dura 30 dias neste aparelho; "Sair" apaga do aparelho, sem revogação no servidor. Galeria até 12 fotos; o armazenamento público aceita só imagens.

  Limites: exige WhatsApp conectado; "aberto agora" usa o expediente do estabelecimento e não considera folgas pontuais; sem avaliações, favoritos ou dados pessoais editáveis na conta.

  Publicar: aplicar 0038, 0039 e 0040 antes do código; `AGENDA_TOKEN_SECRET` com 32 caracteres ou mais. Telas conferidas com banco e WhatsApp simulados.
- [x] **Fase 4** (mesma branch, sem publicar): convite e área do profissional (`/equipe`) com permissões, comissão por serviço e metas mensais.

  Acesso: o dono gera um link (7 dias, uso único; o banco guarda só o hash); gerar outro desliga a conta anterior; profissional removido ou inativo perde o acesso. Permissões: alterar os próprios atendimentos, ver ganhos, ver WhatsApp dos próprios clientes, ver horários ocupados dos colegas. Profissional não lê nenhuma tabela; não altera atendimento concluído ou cancelado (só informa o pagamento que faltava) nem conclui atendimento de dia futuro.

  Comissão: profissional no serviço, depois o serviço, depois o percentual do profissional; com vários serviços, média ponderada pelo preço. Só vale para atendimentos concluídos depois da mudança.

  Metas: faturamento (sem produtos) e atendimentos concluídos no mês, pelo fuso da loja; a meta continua até ser trocada.

  Limites: o profissional não cria nem remarca; não há papel de recepção ou gerente; sem avisos push para o profissional; adicionais seguem o percentual do serviço. Telas conferidas com banco simulado. Aplicar 0038 a 0041 antes do código.
- [x] **Fase 5** (mesma branch, sem publicar): promoções, cupons, disparos, avaliações e lista de espera, em `/painel/marketing`.

  Desconto: vale o maior entre a melhor promoção e o cupom, sem somar; incide sobre serviços e adicionais, não sobre produto; dias e horários da promoção são os do atendimento; remarcar mantém o preço; reserva cancelada devolve o uso do cupom. **Só na reserva pelo site** (painel e atendente de IA cobram o preço cheio). O banco calcula o valor; a tela só mostra a prévia.

  Disparos: só quem consentiu e não respondeu PARAR; 500 por disparo, 3 por dia, um ativo por vez, um por cliente a cada 7 dias; envio das 9h às 20h, até 10 por rodada de 5 minutos por estabelecimento; envio interrompido não é repetido.

  Avaliações: só atendimento concluído há menos de 90 dias, uma vez, pelo Perfil (exige WhatsApp conectado para o código); aparece o primeiro nome; o dono responde ou oculta, sem editar nota nem texto. A nota antiga do profissional (`barbeiros.avaliacao`) continua sendo digitada pelo dono e não vem destas avaliações.

  Lista de espera: entra quando o dia não tem horário; até 3 por telefone; o aviso não reserva a vaga; um aviso por serviço e dia a cada rodada.

  Limites: sem aviso de cancelamento ao estabelecimento; sem e-mail ou SMS; promoções e cupons não são editados (excluir e criar de novo), só ligados e desligados; sem aviso automático pedindo avaliação.

  Testes: `bun x vitest run scripts/banco-divulgacao scripts/promocoes`. Telas conferidas com banco e WhatsApp simulados. Aplicar 0038 a 0043 antes do código.
- [ ] **Avisos de cancelamento** (previsto na fase 5, não feito)
- [x] **Fase 6** (mesma branch, sem publicar): caixa (`/painel/caixa`), métricas, planos e registro no painel adm, e agenda assinável (`/painel/integracoes`).

  Caixa: só o dono; um aberto por vez; soma o que foi marcado como pago depois da abertura (atendimentos concluídos, loja, pacotes, assinaturas e cartões-presente). Dinheiro esperado = abertura + dinheiro recebido + reforços − retiradas. Fechado não reabre; o resumo do fechamento é guardado.

  Superadmin: limites e recursos dos planos (preços continuam no código e no Stripe), métricas, falhas de 7 dias e as últimas 200 ações registradas. Erros do servidor web continuam só no log do contêiner.

  Agenda externa: endereço `.ics` por estabelecimento ou profissional, só leitura, com primeiro nome e sem telefone; o banco guarda só o hash; gerar outro desliga o anterior.

  Limites: pagamentos feitos antes da migração 0044 não entram no caixa; despesa paga da gaveta precisa ser lançada como retirada; uso de cartão-presente ou pacote marcado como "outro" aparece de novo no total (não afeta o dinheiro esperado); sem gateway de pagamento e sem Reserva com o Google.

  Testes: `bun x vitest run scripts/banco-caixa scripts/ics`. Telas conferidas com banco simulado. Aplicar 0038 a 0044 antes do código.
