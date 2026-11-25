# Foto de perfil do cliente

O cliente não tem login na página pública, então a foto só pode ser enviada por quem acabou de agendar com aquele WhatsApp. Assim ninguém troca a foto de outra pessoa só sabendo o número.

## Para o cliente
- **Depois de agendar:** na tela de confirmação aparece um cartão "Adicione sua foto (opcional)" com câmera ou galeria, prévia redonda e "Agora não".
- **Em "Meu perfil":** se o celular já tem um agendamento feito nele, mostra a foto atual com "Trocar foto" e "Remover". Sem agendamento, aparece "Agende uma vez para adicionar sua foto".
- A foto é cortada em quadrado e reduzida no próprio celular (até 512px) antes de enviar. Aceita JPG, PNG e WebP de até 5 MB.

## No painel
- A foto aparece em Clientes (lista e ficha), nos cartões e no painel lateral da Agenda, em Aniversariantes e em Fidelidade. Sem foto, continuam as iniciais.
- Na ficha, a equipe pode remover uma foto imprópria.
- Opção em Personalização → Agenda: "Permitir que clientes enviem foto", ligada de início. Desligada, a página pública não pede nem aceita fotos.

## Privacidade
- As fotos ficam guardadas de forma privada, e só a equipe daquele estabelecimento as vê.
- As fotos não aparecem na página pública para outros clientes.

## Detalhes técnicos
- Migração: `clientes.foto text null`, `barbearias.foto_cliente_publica boolean default true`; funções service_role-only `foto_cliente_por_token(_token, _caminho)` (valida HMAC via `_verificar_token`, deriva barbearia/telefone do agendamento, recusa quando desligado) e `foto_cliente_pendente_por_token`.
- Bucket privado `clientes-fotos` (5 MB, image/jpeg|png|webp); caminho `{barbearia_id}/{cliente_id}/{uuid}.webp`; política SELECT/DELETE em `storage.objects` só para dono/equipe da barbearia do prefixo.
- Server functions `enviarFotoCliente` / `removerFotoCliente` (públicas, validam token, tamanho e tipo, sobem com admin client) e `fotoClienteMeu(token)`.
- Token do último agendamento guardado no aparelho por slug (localStorage) para a tela Meu perfil.
- Painel: hook `useFotosClientes(ids)` gera URLs assinadas em lote (1h) e componente `AvatarCliente`.
- Teste `scripts/teste-foto-cliente.ts`: token inválido recusado, outra barbearia recusada, opção desligada recusa, arquivo grande/tipo errado recusado, equipe de outra barbearia não lê a foto. Rodar também `scripts/teste-isolamento.ts`.
