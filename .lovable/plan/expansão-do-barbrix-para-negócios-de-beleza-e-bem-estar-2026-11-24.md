# Expansão do Barbrix para negócios de beleza e bem-estar

## Fase 1 — Auditoria (resumo)

**Telas e módulos existentes:** página inicial, cadastro/login, onboarding, painel (início, agenda, equipe, horários, serviços, produtos, clientes, clube: assinaturas/pacotes/cartão presente/fidelidade, comissões, financeiro, atendente IA, conversas, personalização, assinatura), página pública do estabelecimento (início, loja, planos, perfil), links de cancelar/remarcar, termos e privacidade, admin.

**O que já é genérico (funciona para qualquer segmento):** motor de agenda no banco (disponibilidade, sobreposição, encaixe, folgas, bloqueios, fuso), horários por profissional, vínculo profissional x serviço com preço próprio, duração por serviço, comissões, produtos/estoque/lucro, financeiro e relatórios, clientes/fidelidade/automações, clube, WhatsApp e cobrança. Nada disso depende de "corte" ou "barba" na regra — só no texto.

**O que é exclusivo de barbearia hoje:** só a linguagem. Cerca de 1.000 ocorrências de "barbearia/barbeiro" em ~40 arquivos, concentradas em: menus e títulos do painel, agenda, equipe, horários, comissões, financeiro, página pública, onboarding, página inicial, e-mails/avisos, textos da IA (prompt "atendente virtual da barbearia", ferramenta "listar_barbeiros") e textos dos lembretes/automações do WhatsApp.

**Nomes técnicos (tabelas `barbearias`, `barbeiros`, colunas `barbearia_id`, rotas `/b/slug`):** ficam como estão. Renomear seria destrutivo e quebraria integrações; o cliente nunca vê esses nomes.

**Pontos de marca a trocar quando o novo nome existir (não mexer agora):** nome "Barbrix" na página inicial, cabeçalhos, título das páginas e PWA; logotipo/ícone; domínio; termos e privacidade; nomes dos modelos do WhatsApp (`barbrix_*`, exigem nova aprovação da Meta); produtos e textos da Stripe; remetente de e-mails. Vou deixar isso listado em um arquivo de pendências de marca.

## Fase 2 — Planejamento

### Núcleo compartilhado + configuração por segmento
- Novo campo **segmento** no estabelecimento (padrão "barbearia", então todas as barbearias atuais continuam exatamente iguais).
- Segmentos: Barbearia, Salão de beleza, Clínica de estética, Manicure e pedicure, Design de sobrancelhas, Extensão de cílios, Massoterapia, Outros (beleza e bem-estar).
- Um **dicionário de termos** em um único lugar do código, por segmento: estabelecimento, profissional (singular/plural), atendimento/procedimento/sessão, exemplo de serviço, categorias sugeridas e serviços sugeridos (nome, duração, preço de referência). Novo segmento = uma entrada nova, sem tela nova.

### O que muda em cada área
- **Onboarding e Personalização:** escolha do segmento; ao escolher, sugestões de serviços prontas para importar com um clique (opcional).
- **Painel inteiro:** textos passam a vir do dicionário (ex.: "Barbeiros" vira "Profissionais"/"Esteticistas" conforme o segmento). Substituição analisada tela a tela, não global.
- **Página pública do cliente:** mesma lógica ("Escolha o profissional", "procedimento" etc.).
- **Atendente IA:** o prompt recebe o segmento e o vocabulário; deixa de dizer "barbearia" e passa a entender procedimentos e sessões. As ferramentas continuam as mesmas (só a descrição muda).
- **Automações e lembretes do WhatsApp:** textos livres usam o nome do estabelecimento; os modelos aprovados na Meta **não** serão alterados agora para não derrubar a aprovação (ficam na lista de marca).
- **Relatórios/financeiro/comissões/produtos:** só terminologia; nenhuma regra de cálculo muda. Indicadores pedidos que ainda faltam (taxa de cancelamento, clientes novos x recorrentes, serviços mais realizados) entram no dashboard usando os relatórios existentes, quando possível.
- **Salas e equipamentos:** só preparação — deixo documentado onde entram (recurso vinculado ao serviço, verificado pelo mesmo motor de agenda). Não implemento agora para não mexer nas regras da agenda.

### O que não muda
Dados, permissões, isolamento entre estabelecimentos, regras financeiras, integrações (Stripe, WhatsApp, Maps), endereço das páginas, marca Barbrix.

## Fase 3–6 — Execução e testes
1. Banco: uma migração só adiciona `segmento` (com valor padrão e validação) e o expõe na página pública. Nada é apagado.
2. Dicionário de termos + acesso a ele em todo o painel e na página pública.
3. Adaptar telas por ordem: menu/painel, agenda, equipe, serviços, comissões, financeiro, clientes, clube, página pública, onboarding, personalização.
4. IA e textos de automação.
5. Testes: rodar todos os testes atuais (agenda, cobrança, isolamento, clientes, financeiro, produtos, comissões, IA, WhatsApp) e um teste novo do dicionário; conferir no navegador uma barbearia (deve estar idêntica) e uma clínica de estética.

## Detalhes técnicos
- `barbearias.segmento text not null default 'barbearia'` com CHECK nos valores; `catalogo_publico` passa a devolver o campo.
- `src/lib/segmentos.ts` (dicionário + `termos(segmento)`), consumido via `useTenant()` e pelo catálogo público; `promptSistema` recebe os termos.
- Registro da decisão no AGENTS.md; pendências de marca em `docs/marca-pendencias.md`.
