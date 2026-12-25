// Textos das páginas de vendas. Uma entrada por nicho; o layout é o mesmo (components/vendas).
// Só afirme aqui o que o sistema realmente faz.

export type Nicho = "geral" | "barbearia" | "salao" | "estetica" | "manicure";

/**
 * Provas sociais REAIS (prints de clientes, com autorização e dados pessoais cobertos).
 * Coloque o arquivo em public/provas/ e acrescente uma linha. Sem nenhuma, a seção não aparece.
 * Ex.: { src: "/provas/ana-whatsapp.jpg", legenda: "Salão em Fortaleza", nichos: ["salao"] }
 * Sem `nichos`, o print aparece em todas as páginas.
 */
export const PROVAS: { src: string; legenda: string; nichos?: Nicho[] }[] = [];

export const provasDe = (n: Nicho) =>
  PROVAS.filter((p) => !p.nichos || n === "geral" || p.nichos.includes(n));

export interface Pergunta {
  p: string;
  r: string;
}

export interface PaginaNicho {
  nicho: Nicho;
  rota: "/" | "/barbearias" | "/saloes-de-beleza" | "/clinicas-de-estetica" | "/manicures";
  rotulo: string;
  titulo: string;
  descricao: string;
  headline: string;
  subheadline: string;
  cta: string;
  /** Pasta em public/demo com as telas gravadas. */
  midia: "geral" | "salao" | "estetica" | "manicure";
  /** Endereço de exemplo mostrado na demonstração do link. */
  exemplo: { slug: string; nome: string; cliente: string; servico: string };
  entregas: { agenda: string; link: string; loja: string; painel: string };
  faq: Pergunta[];
}

const cobranca: Pergunta = {
  p: "Posso cancelar quando quiser?",
  r: "Sim, pelo próprio painel. O acesso continua até o fim do período já pago. O pagamento é no cartão.",
};
const lembrete: Pergunta = {
  p: "Os lembretes vão pelo WhatsApp?",
  r: "Sim, depois que você conecta uma conta do WhatsApp Business. A Meta pode cobrar pelo envio das mensagens.",
};

export const PAGINAS: Record<Nicho, PaginaNicho> = {
  geral: {
    nicho: "geral",
    rota: "/",
    rotulo: "Todos os negócios",
    titulo: "Marrqá — sua agenda online no ar ainda hoje",
    descricao:
      "Seu cliente marca sozinho, 24 horas por dia, por um link seu. Agenda, loja e gestão no mesmo lugar.",
    headline: "Seus clientes marcando horário sozinhos, 24h por dia. No ar ainda hoje.",
    subheadline:
      "Sem app para o cliente baixar e sem complicação para você: cadastre seus serviços, compartilhe o seu link e os horários caem direto na agenda.",
    cta: "Criar minha agenda",
    midia: "geral",
    exemplo: {
      slug: "studio-norte",
      nome: "Studio Norte",
      cliente: "Carlos",
      servico: "Corte masculino",
    },
    entregas: {
      agenda: "O cliente escolhe profissional, serviço e horário livre, até de madrugada.",
      link: "Cole no Instagram ou mande no WhatsApp. Abriu, marcou.",
      loja: "Seus produtos na mesma página em que o cliente agenda.",
      painel: "O dia inteiro da equipe numa tela só, sem caderno e sem horário duplicado.",
    },
    faq: [
      {
        p: "Meu cliente precisa baixar aplicativo?",
        r: "Não. Ele abre o seu link no navegador e agenda sem criar conta.",
      },
      {
        p: "Não entendo de tecnologia. Vou conseguir?",
        r: "Sim. Você cadastra serviços, equipe e horários em um passo a passo, pelo celular.",
      },
      { p: "Quanto tempo leva para começar?", r: "Dá para publicar sua agenda no mesmo dia." },
      {
        p: "E quem continua me chamando no WhatsApp?",
        r: "Responda com o seu link. Você também pode ligar o atendente de IA para marcar horários por você.",
      },
      {
        p: "Vai marcar dois clientes no mesmo horário?",
        r: "Não. O sistema só oferece horários livres e bloqueia sobreposição.",
      },
      lembrete,
      cobranca,
    ],
  },
  barbearia: {
    nicho: "barbearia",
    rota: "/barbearias",
    rotulo: "Barbearias",
    titulo: "Agenda online para barbearia — Marrqá",
    descricao:
      "Sua barbearia recebendo agendamentos sozinha enquanto você corta. No ar ainda hoje.",
    headline:
      "Pare de largar a máquina para responder horário. Sua barbearia agendando sozinha ainda hoje.",
    subheadline:
      "O cliente escolhe o barbeiro e o horário pelo seu link, sem baixar nada. Você cadastra os serviços uma vez e acompanha agenda, comissão e caixa pelo celular.",
    cta: "Criar agenda da minha barbearia",
    midia: "geral",
    exemplo: {
      slug: "studio-norte",
      nome: "Studio Norte",
      cliente: "Carlos",
      servico: "Corte masculino",
    },
    entregas: {
      agenda: "O cliente escolhe o barbeiro, o serviço e o horário enquanto você atende.",
      link: "Na bio do Instagram e no WhatsApp da barbearia.",
      loja: "Pomada, óleo e shampoo oferecidos junto do corte.",
      painel: "A cadeira de cada barbeiro numa tela só, com comissão calculada.",
    },
    faq: [
      {
        p: "Meu cliente prefere mandar mensagem. E agora?",
        r: "Responda com o link: ele vê os horários livres e marca sozinho. O atendente de IA também pode marcar pelo WhatsApp.",
      },
      {
        p: "Cada barbeiro tem a própria agenda?",
        r: "Sim, com horários, serviços e folgas de cada um.",
      },
      {
        p: "Calcula a comissão dos barbeiros?",
        r: "Sim. Você define a porcentagem de cada um e acompanha o que já foi pago.",
      },
      {
        p: "E o cliente que marca e não aparece?",
        r: "Ele pode cancelar ou remarcar pelo link, e você registra as faltas no histórico dele.",
      },
      {
        p: "Consigo encaixar quem chega sem marcar?",
        r: "Sim. Você lança o encaixe direto na agenda.",
      },
      lembrete,
      cobranca,
    ],
  },
  salao: {
    nicho: "salao",
    rota: "/saloes-de-beleza",
    rotulo: "Salões de beleza",
    titulo: "Agenda online para salão de beleza — Marrqá",
    descricao: "Suas clientes marcando corte, cor e escova sozinhas. Sua agenda no ar ainda hoje.",
    headline: "Sua agenda cheia e organizada, sem passar o dia no WhatsApp. Comece ainda hoje.",
    subheadline:
      "A cliente escolhe o serviço, a profissional e o horário pelo seu link, sem baixar app. Cada serviço ocupa o tempo certo, da escova à coloração.",
    cta: "Criar agenda do meu salão",
    midia: "salao",
    exemplo: {
      slug: "espaco-aurora",
      nome: "Espaço Aurora",
      cliente: "Ana",
      servico: "Corte feminino",
    },
    entregas: {
      agenda: "A cliente vê só os horários em que o serviço realmente cabe.",
      link: "Na bio do Instagram, logo abaixo das fotos do seu trabalho.",
      loja: "Os produtos de tratamento que você usa, à venda na mesma página.",
      painel: "Todas as profissionais lado a lado, sem choque de horário.",
    },
    faq: [
      {
        p: "Serviços demorados, como coloração, bagunçam a agenda?",
        r: "Não. Cada serviço tem sua duração, e o horário só aparece se couber inteiro.",
      },
      {
        p: "A cliente escolhe com quem quer fazer?",
        r: "Sim, ou marca com quem estiver disponível.",
      },
      { p: "Minhas clientes vão precisar de cadastro?", r: "Não. Basta nome e WhatsApp." },
      { p: "Consigo pagar comissão por profissional?", r: "Sim, com a porcentagem de cada uma." },
      {
        p: "Dá para trazer de volta quem sumiu?",
        r: "Sim. O sistema mostra quem está há tempo sem voltar, para você chamar.",
      },
      lembrete,
      cobranca,
    ],
  },
  estetica: {
    nicho: "estetica",
    rota: "/clinicas-de-estetica",
    rotulo: "Clínicas de estética",
    titulo: "Agendamento online para clínica de estética — Marrqá",
    descricao:
      "Agendamento online com a sua marca, histórico de clientes e financeiro. No ar ainda hoje.",
    headline: "Menos horário vago e uma agenda com a cara da sua clínica, publicada ainda hoje.",
    subheadline:
      "Seus clientes agendam pelo seu link, sem instalar nada. Você acompanha histórico, retornos e faturamento, e os dados de um negócio não se misturam com os de outro.",
    cta: "Criar agenda da minha clínica",
    midia: "estetica",
    exemplo: {
      slug: "clinica-serena",
      nome: "Clínica Serena",
      cliente: "Ana",
      servico: "Limpeza de pele",
    },
    entregas: {
      agenda: "Procedimento, profissional e horário escolhidos sem ligação.",
      link: "Um endereço profissional para anúncios, Instagram e WhatsApp.",
      loja: "Dermocosméticos indicados no atendimento, à venda na mesma página.",
      painel: "Profissionais e procedimentos do dia numa única tela.",
    },
    faq: [
      {
        p: "Ajuda a reduzir faltas?",
        r: "Os lembretes e o link para remarcar ajudam o cliente a avisar em vez de sumir.",
      },
      lembrete,
      {
        p: "Os dados dos meus clientes ficam protegidos?",
        r: "Cada clínica só enxerga os próprios dados. Há opção de descadastro das mensagens.",
      },
      {
        p: "Vendo pacotes de sessões. Dá para controlar?",
        r: "Sim. Você cria o pacote e registra cada sessão usada.",
      },
      {
        p: "Serve como prontuário?",
        r: "Não. O Marrqá cuida de agenda, clientes, vendas e financeiro.",
      },
      {
        p: "A equipe precisa de treinamento longo?",
        r: "Não. A agenda funciona no computador e no celular, com poucos cliques.",
      },
      cobranca,
    ],
  },
  manicure: {
    nicho: "manicure",
    rota: "/manicures",
    rotulo: "Manicures",
    titulo: "Agenda online para manicure — Marrqá",
    descricao: "Suas clientes marcando sozinhas enquanto você atende. No ar ainda hoje.",
    headline: "Não pare o esmalte para responder mensagem. Sua agenda marcando sozinha ainda hoje.",
    subheadline:
      "Sua cliente abre o link, escolhe o serviço e o horário e pronto, sem baixar nada. Funciona para quem atende sozinha, direto pelo celular.",
    cta: "Criar minha agenda",
    midia: "manicure",
    exemplo: {
      slug: "atelie-das-unhas",
      nome: "Ateliê das Unhas",
      cliente: "Ana",
      servico: "Manicure",
    },
    entregas: {
      agenda: "Do esmalte simples ao alongamento, cada um com seu tempo.",
      link: "Na bio do Instagram, junto das fotos das suas unhas.",
      loja: "Óleo de cutícula, cremes e bases à venda sem esforço extra.",
      painel: "Seu dia inteiro na palma da mão.",
    },
    faq: [
      {
        p: "Atendo sozinha. Vale a pena?",
        r: "Sim. É justamente quem não tem recepção que mais ganha com o cliente marcando sozinho.",
      },
      { p: "Preciso de computador?", r: "Não. Dá para fazer tudo pelo celular." },
      {
        p: "Minha cliente vai saber usar?",
        r: "Ela só abre o link, escolhe e confirma. Não precisa de conta.",
      },
      {
        p: "Posso bloquear folga e horário de almoço?",
        r: "Sim. Horário bloqueado não aparece para a cliente.",
      },
      {
        p: "Dá para cobrar sinal pelo sistema?",
        r: "Ainda não. O pagamento do atendimento é combinado direto com a cliente.",
      },
      lembrete,
      cobranca,
    ],
  },
};
