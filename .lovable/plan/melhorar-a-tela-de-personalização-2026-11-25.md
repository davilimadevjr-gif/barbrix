# Melhorar a tela de Personalização

Somente visual e organização; os dados salvos e as regras continuam iguais.

## O que muda
1. **Seções em vez de um formulário longo.** Abas no topo (celular: lista rolável):
   - Identidade: nome, link público (com botão copiar e aviso se o link já existe), logo e banner.
   - Contato e localização: endereço, WhatsApp.
   - Negócio e menu: tipo de negócio e partes do menu em cartões com ícone e descrição curta, no lugar das caixinhas.
   - Agenda: fuso horário e limite de agendamentos em aberto, com explicação de cada um.
   - Aparência: cores prontas + seletor de cor livre, com aviso se a cor fica ilegível no texto.
   - Redes sociais: cada campo com o ícone da rede, prefixo (ex.: instagram.com/) e marca de "ok" ou "link inválido".
2. **Barra de salvar fixa no rodapé**, que aparece só quando há alterações: "Você tem alterações não salvas" + Descartar / Salvar. Aviso ao sair da página sem salvar.
3. **Prévia ao vivo fixa ao lado** (computador) ou num botão "Ver prévia" (celular), com troca entre visual de celular e de computador, atualizando enquanto você digita.
4. **Checklist da página**: barra de progresso "Sua página está 80% completa" com o que falta (logo, banner, endereço, redes, foto da equipe), cada item leva à seção certa.
5. **Banner e logo**: indicação do tamanho ideal e recorte mostrado como vai aparecer.

## Detalhes técnicos
- Arquivo `src/routes/painel.personalizacao.tsx`, dividido em componentes em `src/components/painel/personalizacao/`.
- Mesmo `salvarBarbearia` e mesmas validações atuais; "não salvo" = comparação do formulário com os dados carregados.
- Verificação no navegador em 394 e 1440px, editando e salvando um campo e voltando ao valor original.
