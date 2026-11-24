# Expansão multissegmento do Operah — plano por fases

O sistema atual continua funcionando; cada fase é uma entrega separada, testada e aprovada antes da próxima. Nenhum dado é apagado.

## Fase 1 — Catálogo de segmentos (base de tudo)
- Ampliar de 8 para ~100 segmentos, organizados nas 10 categorias do documento (Beleza, Saúde, Automotivo, Pet, Educação, Consultorias, Residencial, Eventos, Moda, Outro).
- "Outro segmento" com campo livre para o ramo informado pelo estabelecimento.
- Em vez de cadastrar termos para cada um dos ~100, cada segmento herda de um **perfil** (ex.: "automotivo", "pet", "educação", "saúde") e só sobrescreve o que for diferente. Ex.: Oficina = mecânicos, serviços, veículos, ordens de serviço; Escola = professores, alunos, aulas, turmas.
- Seleção em Personalização e no cadastro inicial: primeiro a categoria, depois o segmento, com busca.
- Serviços sugeridos por perfil.

## Fase 2 — Módulos ligáveis por segmento
- Cada perfil define quais módulos aparecem no menu (ex.: Loja e Fidelidade podem não fazer sentido para consultoria). O dono pode ligar/desligar módulos em Configurações.
- Esconder menu não bloqueia dados: tudo continua salvo.

## Fase 3 — Cadastros complementares do cliente
- Ficha do cliente ganha abas opcionais por perfil, sem formulário gigante:
  - Pet: animais (nome, espécie, raça, porte, observações).
  - Automotivo: veículos (placa, modelo, ano, km) e histórico.
  - Educação: aluno/responsável.
- Agendamento pode ser vinculado a um animal ou veículo.
- Saúde: somente campos administrativos; nada de prontuário clínico nesta fase (exige cuidados extras de LGPD).

## Fase 4 — Recursos físicos na agenda
- Salas e equipamentos como recursos reserváveis; serviço pode exigir sala e/ou equipamento; o banco impede reservas sobrepostas do mesmo recurso (mesma regra que já protege os profissionais).

## Fase 5 — Ordens de serviço (automotivo/residencial)
- OS com status (aberta, em andamento, aguardando peça, concluída), itens de serviço/peças, endereço de atendimento, ligada ao financeiro existente.

## Fase 6 — Aulas em grupo e recorrência (educação, pilates, yoga)
- Turmas com capacidade, aulas recorrentes semanais, matrícula de alunos, ocupação.

## Fase 7 — Painel, financeiro e IA por segmento
- Painel inicial com indicadores gerais + específicos do perfil (veículos atendidos, alunos ativos, ocupação de turmas…).
- Financeiro: adicionar contas a pagar/receber com vencimento sobre a estrutura existente (sem duplicar).
- IA recebe perfil, módulos ativos e vocabulário; respostas adequadas (ex.: pedir placa na oficina, nome do pet no banho e tosa).

## Fora deste plano
- Prontuário de saúde, contratos de eventos e emissão fiscal: precisam de definição própria.
- Mudança do endereço do app e dos modelos de WhatsApp (já em pendências da marca).

## Detalhes técnicos
- Fase 1: `src/lib/segmentos.ts` vira catálogo `perfis` + `segmentos` (id, categoria, perfil, overrides). O CHECK de `barbearias.segmento` é substituído por validação contra a lista (migração aditiva) + nova coluna `segmento_outro text`. Ids antigos preservados.
- Fase 2: `barbearias.modulos jsonb` (nulo = padrão do perfil); menu do painel lê `modulosAtivos()`.
- Fase 3+: novas tabelas com `barbearia_id`, RLS por dono, sem SELECT público; `agendamentos.pet_id/veiculo_id` nulos.
- Fase 4: `recursos` + `servico_recursos` + `agendamento_recursos` com exclusion constraint em `tstzrange`; integrar em `buscar_horarios`/`criar_agendamento`; rodar `teste-motor-agenda.ts` e `teste-isolamento.ts`.
- Cada fase: testes de regra + isolamento antes de concluir.

Sugestão: aprovar e eu executo a **Fase 1** agora; as demais você libera uma a uma.
