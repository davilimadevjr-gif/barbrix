// Catálogo central de segmentos. Cada segmento herda os termos de um PERFIL
// e só sobrescreve o que for diferente. Novo segmento = nova linha em CATALOGO.
// O banco só valida o formato do id (barbearias.segmento); a lista vive aqui.

export type Perfil =
  | "beleza" | "saude" | "automotivo" | "pet" | "educacao"
  | "consultoria" | "residencial" | "eventos" | "moda" | "outro";

export type Segmento = string;

export interface ServicoSugerido { nome: string; categoria: string; duracao: number; preco: number }

export interface Termos {
  segmento: Segmento;
  perfil: Perfil;
  categoria: string;           // rótulo da categoria (grupo)
  rotulo: string;              // nome do segmento
  estabelecimento: string;     // "barbearia", "clínica", "oficina"…
  profissional: string;        // singular minúsculo
  profissionais: string;
  atendimento: string;         // "atendimento", "procedimento", "sessão", "aula"
  atendimentos: string;
  cliente: string;             // "cliente", "aluno", "tutor"
  clientes: string;
  servico: string;             // "serviço", "procedimento", "aula"
  servicos: string;
  exemploServico: string;
  sugestoes: ServicoSugerido[];
}

type Base = Omit<Termos, "segmento" | "rotulo" | "perfil">;
const s = (nome: string, categoria: string, duracao: number, preco: number): ServicoSugerido => ({ nome, categoria, duracao, preco });
const comum = { atendimento: "atendimento", atendimentos: "atendimentos", cliente: "cliente", clientes: "clientes", servico: "serviço", servicos: "serviços" };

export const PERFIS: Record<Perfil, Base> = {
  beleza: { ...comum, categoria: "Beleza e estética", estabelecimento: "estabelecimento", profissional: "profissional", profissionais: "profissionais", exemploServico: "Serviço",
    sugestoes: [s("Atendimento padrão", "Geral", 60, 80)] },
  saude: { ...comum, categoria: "Saúde e bem-estar", estabelecimento: "clínica", profissional: "profissional", profissionais: "profissionais", atendimento: "sessão", atendimentos: "sessões", cliente: "paciente", clientes: "pacientes", exemploServico: "Consulta",
    sugestoes: [s("Consulta", "Consulta", 50, 150), s("Retorno", "Consulta", 30, 80), s("Avaliação inicial", "Avaliação", 60, 180)] },
  automotivo: { ...comum, categoria: "Automotivo", estabelecimento: "oficina", profissional: "mecânico", profissionais: "mecânicos", exemploServico: "Revisão",
    sugestoes: [s("Revisão", "Manutenção", 120, 250), s("Troca de óleo", "Manutenção", 40, 120), s("Diagnóstico", "Avaliação", 60, 100)] },
  pet: { ...comum, categoria: "Pet e animais", estabelecimento: "pet shop", profissional: "profissional", profissionais: "profissionais", cliente: "tutor", clientes: "tutores", exemploServico: "Banho e tosa",
    sugestoes: [s("Banho", "Higiene", 60, 50), s("Banho e tosa", "Higiene", 90, 80), s("Tosa higiênica", "Higiene", 40, 40)] },
  educacao: { ...comum, categoria: "Educação e treinamentos", estabelecimento: "escola", profissional: "professor", profissionais: "professores", atendimento: "aula", atendimentos: "aulas", cliente: "aluno", clientes: "alunos", servico: "aula", servicos: "aulas", exemploServico: "Aula individual",
    sugestoes: [s("Aula individual", "Aulas", 60, 80), s("Aula experimental", "Aulas", 60, 0), s("Pacote mensal", "Aulas", 60, 300)] },
  consultoria: { ...comum, categoria: "Serviços profissionais e consultorias", estabelecimento: "escritório", profissional: "consultor", profissionais: "consultores", atendimento: "reunião", atendimentos: "reuniões", exemploServico: "Reunião de diagnóstico",
    sugestoes: [s("Reunião inicial", "Reunião", 60, 0), s("Consultoria (1 h)", "Consultoria", 60, 250)] },
  residencial: { ...comum, categoria: "Serviços residenciais e manutenção", estabelecimento: "empresa", profissional: "técnico", profissionais: "técnicos", atendimento: "visita", atendimentos: "visitas", exemploServico: "Visita técnica",
    sugestoes: [s("Visita técnica", "Visita", 60, 80), s("Orçamento", "Visita", 30, 0), s("Manutenção", "Serviço", 120, 200)] },
  eventos: { ...comum, categoria: "Eventos, fotografia e produção", estabelecimento: "estúdio", profissional: "profissional", profissionais: "profissionais", atendimento: "sessão", atendimentos: "sessões", exemploServico: "Ensaio fotográfico",
    sugestoes: [s("Reunião de briefing", "Reunião", 60, 0), s("Ensaio (1 h)", "Sessão", 60, 300)] },
  moda: { ...comum, categoria: "Moda e serviços pessoais", estabelecimento: "ateliê", profissional: "profissional", profissionais: "profissionais", exemploServico: "Ajuste de roupa",
    sugestoes: [s("Prova", "Atendimento", 30, 0), s("Ajuste simples", "Ajustes", 30, 30)] },
  outro: { ...comum, categoria: "Outros segmentos", estabelecimento: "estabelecimento", profissional: "profissional", profissionais: "profissionais", exemploServico: "Serviço", sugestoes: [] },
};

type Item = [id: string, perfil: Perfil, rotulo: string, extra?: Partial<Base>];

// Termos específicos reutilizados
const proc = { atendimento: "procedimento", atendimentos: "procedimentos", servico: "procedimento", servicos: "procedimentos" };
const sessao = { atendimento: "sessão", atendimentos: "sessões" };
const studio = { estabelecimento: "estúdio" };
const vet = { estabelecimento: "clínica", profissional: "veterinário", profissionais: "veterinários", atendimento: "consulta", atendimentos: "consultas", exemploServico: "Consulta", sugestoes: [s("Consulta", "Clínica", 30, 150), s("Vacina", "Clínica", 20, 90)] };

const CATALOGO: Item[] = [
  // A. Beleza e estética (ids antigos preservados)
  ["barbearia", "beleza", "Barbearia", { estabelecimento: "barbearia", profissional: "barbeiro", profissionais: "barbeiros", exemploServico: "Corte degradê",
    sugestoes: [s("Corte", "Cabelo", 30, 40), s("Barba", "Barba", 30, 30), s("Corte + barba", "Combo", 60, 65)] }],
  ["salao", "beleza", "Salão de beleza", { estabelecimento: "salão", exemploServico: "Escova",
    sugestoes: [s("Escova", "Cabelo", 45, 60), s("Coloração", "Cabelo", 120, 180), s("Corte feminino", "Cabelo", 60, 90), s("Hidratação", "Tratamento", 45, 80)] }],
  ["estetica", "beleza", "Clínica de estética", { ...proc, estabelecimento: "clínica", profissional: "esteticista", profissionais: "esteticistas", exemploServico: "Limpeza de pele",
    sugestoes: [s("Limpeza de pele", "Facial", 60, 150), s("Drenagem linfática", "Corporal", 60, 120), s("Peeling", "Facial", 45, 180)] }],
  ["manicure", "beleza", "Manicure e pedicure", { ...studio, profissional: "manicure", profissionais: "manicures", exemploServico: "Pé e mão",
    sugestoes: [s("Mão", "Unhas", 40, 30), s("Pé", "Unhas", 40, 35), s("Pé e mão", "Unhas", 80, 60), s("Alongamento em gel", "Unhas", 120, 150)] }],
  ["sobrancelhas", "beleza", "Design de sobrancelhas", { ...studio, profissional: "designer", profissionais: "designers", exemploServico: "Design com henna",
    sugestoes: [s("Design simples", "Sobrancelhas", 30, 40), s("Design com henna", "Sobrancelhas", 45, 60), s("Brow lamination", "Sobrancelhas", 60, 120)] }],
  ["cilios", "beleza", "Extensão de cílios", { ...studio, profissional: "lash designer", profissionais: "lash designers", exemploServico: "Volume brasileiro",
    sugestoes: [s("Fio a fio", "Cílios", 120, 150), s("Volume brasileiro", "Cílios", 120, 170), s("Manutenção", "Cílios", 60, 90)] }],
  ["maquiagem", "beleza", "Maquiador(a)", { ...studio, profissional: "maquiador", profissionais: "maquiadores", exemploServico: "Maquiagem social", sugestoes: [s("Maquiagem social", "Maquiagem", 60, 150), s("Maquiagem de noiva", "Maquiagem", 120, 500)] }],
  ["micropigmentacao", "beleza", "Micropigmentação", { ...studio, ...proc, exemploServico: "Micropigmentação de sobrancelhas", sugestoes: [s("Sobrancelhas", "Micropigmentação", 120, 450), s("Retoque", "Micropigmentação", 60, 150)] }],
  ["depilacao", "beleza", "Estúdio de depilação", { ...studio, exemploServico: "Depilação de pernas", sugestoes: [s("Pernas", "Depilação", 40, 70), s("Axilas", "Depilação", 15, 25), s("Virilha", "Depilação", 30, 50)] }],
  ["spa", "beleza", "Spa", { ...sessao, estabelecimento: "spa", profissional: "terapeuta", profissionais: "terapeutas", exemploServico: "Day spa", sugestoes: [s("Day spa", "Spa", 180, 350), s("Massagem relaxante", "Massagem", 60, 150)] }],
  ["massoterapia", "beleza", "Massoterapia", { ...sessao, estabelecimento: "espaço", profissional: "terapeuta", profissionais: "terapeutas", exemploServico: "Massagem relaxante",
    sugestoes: [s("Massagem relaxante", "Massagem", 60, 120), s("Quick massage", "Massagem", 20, 50), s("Pedras quentes", "Massagem", 90, 180)] }],
  ["podologia", "beleza", "Podologia", { ...sessao, estabelecimento: "consultório", profissional: "podólogo", profissionais: "podólogos", exemploServico: "Podologia completa", sugestoes: [s("Podologia completa", "Podologia", 60, 120), s("Unha encravada", "Podologia", 40, 100)] }],
  ["bronzeamento", "beleza", "Estúdio de bronzeamento", { ...studio, ...sessao, exemploServico: "Bronzeamento natural", sugestoes: [s("Bronzeamento natural", "Bronzeamento", 60, 120), s("Bronze a jato", "Bronzeamento", 30, 100)] }],
  ["cabeleireiro", "beleza", "Cabeleireiro especializado", { estabelecimento: "salão", profissional: "cabeleireiro", profissionais: "cabeleireiros", exemploServico: "Corte", sugestoes: [s("Corte", "Cabelo", 60, 90), s("Mechas", "Cabelo", 180, 350)] }],
  ["centro_beleza", "beleza", "Centro de beleza e bem-estar", { estabelecimento: "espaço", exemploServico: "Escova" }],
  // B. Saúde e bem-estar
  ["fisioterapia", "saude", "Clínica de fisioterapia", { profissional: "fisioterapeuta", profissionais: "fisioterapeutas", exemploServico: "Sessão de fisioterapia" }],
  ["nutricao", "saude", "Consultório de nutrição", { estabelecimento: "consultório", profissional: "nutricionista", profissionais: "nutricionistas", atendimento: "consulta", atendimentos: "consultas" }],
  ["psicologia", "saude", "Consultório de psicologia", { estabelecimento: "consultório", profissional: "psicólogo", profissionais: "psicólogos", exemploServico: "Sessão de terapia", sugestoes: [s("Sessão individual", "Terapia", 50, 180)] }],
  ["terapia_ocupacional", "saude", "Clínica de terapia ocupacional", { profissional: "terapeuta ocupacional", profissionais: "terapeutas ocupacionais" }],
  ["fonoaudiologia", "saude", "Clínica de fonoaudiologia", { profissional: "fonoaudiólogo", profissionais: "fonoaudiólogos" }],
  ["quiropraxia", "saude", "Clínica de quiropraxia", { profissional: "quiropraxista", profissionais: "quiropraxistas" }],
  ["odontologia", "saude", "Consultório de odontologia", { ...proc, estabelecimento: "consultório", profissional: "dentista", profissionais: "dentistas", exemploServico: "Limpeza", sugestoes: [s("Avaliação", "Clínica", 30, 0), s("Limpeza", "Prevenção", 45, 200), s("Clareamento", "Estética", 60, 600)] }],
  ["clinica_medica", "saude", "Clínica médica", { profissional: "médico", profissionais: "médicos", atendimento: "consulta", atendimentos: "consultas" }],
  ["veterinaria", "pet", "Clínica veterinária", vet],
  ["pilates", "saude", "Estúdio de Pilates", { ...studio, profissional: "instrutor", profissionais: "instrutores", atendimento: "aula", atendimentos: "aulas", cliente: "aluno", clientes: "alunos", servico: "aula", servicos: "aulas", exemploServico: "Aula de Pilates", sugestoes: [s("Aula experimental", "Aulas", 50, 0), s("Aula avulsa", "Aulas", 50, 70)] }],
  ["yoga", "saude", "Estúdio de yoga", { ...studio, profissional: "instrutor", profissionais: "instrutores", atendimento: "aula", atendimentos: "aulas", cliente: "aluno", clientes: "alunos", servico: "aula", servicos: "aulas", exemploServico: "Aula de yoga" }],
  ["personal", "saude", "Personal trainer", { estabelecimento: "estúdio", profissional: "personal", profissionais: "personais", atendimento: "treino", atendimentos: "treinos", cliente: "aluno", clientes: "alunos", exemploServico: "Treino personalizado", sugestoes: [s("Treino (1 h)", "Treino", 60, 100), s("Avaliação física", "Avaliação", 45, 80)] }],
  ["academia", "saude", "Academia", { estabelecimento: "academia", profissional: "instrutor", profissionais: "instrutores", atendimento: "treino", atendimentos: "treinos", cliente: "aluno", clientes: "alunos", exemploServico: "Avaliação física", sugestoes: [s("Avaliação física", "Avaliação", 45, 80)] }],
  ["funcional", "saude", "Centro de treinamento funcional", { estabelecimento: "centro", profissional: "treinador", profissionais: "treinadores", atendimento: "aula", atendimentos: "aulas", cliente: "aluno", clientes: "alunos", servico: "aula", servicos: "aulas" }],
  ["reabilitacao", "saude", "Terapia e reabilitação", { profissional: "terapeuta", profissionais: "terapeutas" }],
  // C. Automotivo
  ["estetica_automotiva", "automotivo", "Estética automotiva", { estabelecimento: "centro de estética", profissional: "detalhador", profissionais: "detalhadores", exemploServico: "Polimento", sugestoes: [s("Lavagem detalhada", "Lavagem", 120, 120), s("Polimento", "Estética", 240, 400), s("Higienização interna", "Interna", 180, 250)] }],
  ["lava_jato", "automotivo", "Lava-jato", { estabelecimento: "lava-jato", profissional: "lavador", profissionais: "lavadores", exemploServico: "Lavagem completa", sugestoes: [s("Lavagem simples", "Lavagem", 30, 40), s("Lavagem completa", "Lavagem", 60, 70), s("Enceramento", "Estética", 60, 80)] }],
  ["oficina", "automotivo", "Oficina mecânica"],
  ["oficina_motos", "automotivo", "Oficina de motos", { exemploServico: "Revisão da moto" }],
  ["auto_center", "automotivo", "Auto center", { estabelecimento: "auto center" }],
  ["borracharia", "automotivo", "Borracharia", { estabelecimento: "borracharia", profissional: "borracheiro", profissionais: "borracheiros", exemploServico: "Conserto de pneu", sugestoes: [s("Conserto de pneu", "Pneus", 30, 40), s("Troca de pneu", "Pneus", 30, 30)] }],
  ["troca_oleo", "automotivo", "Troca de óleo", { estabelecimento: "centro", exemploServico: "Troca de óleo" }],
  ["alinhamento", "automotivo", "Alinhamento e balanceamento", { estabelecimento: "centro", exemploServico: "Alinhamento", sugestoes: [s("Alinhamento", "Suspensão", 40, 80), s("Balanceamento", "Rodas", 40, 60)] }],
  ["insulfilm", "automotivo", "Instalação de insulfilm", { estabelecimento: "loja", profissional: "instalador", profissionais: "instaladores", exemploServico: "Insulfilm completo" }],
  ["acessorios_auto", "automotivo", "Acessórios automotivos", { estabelecimento: "loja", profissional: "instalador", profissionais: "instaladores", exemploServico: "Instalação de som" }],
  ["martelinho", "automotivo", "Martelinho de ouro", { profissional: "funileiro", profissionais: "funileiros", exemploServico: "Reparo de amassado" }],
  ["reparacao_auto", "automotivo", "Centro de reparação automotiva", { estabelecimento: "centro" }],
  // D. Pet
  ["pet_shop", "pet", "Pet shop"],
  ["banho_tosa", "pet", "Banho e tosa", { profissional: "tosador", profissionais: "tosadores" }],
  ["hospital_veterinario", "pet", "Hospital veterinário", { ...vet, estabelecimento: "hospital" }],
  ["creche_pet", "pet", "Creche para pets", { estabelecimento: "creche", profissional: "monitor", profissionais: "monitores", atendimento: "diária", atendimentos: "diárias", exemploServico: "Diária", sugestoes: [s("Diária", "Creche", 480, 70)] }],
  ["hotel_pet", "pet", "Hotel para animais", { estabelecimento: "hotel", profissional: "monitor", profissionais: "monitores", atendimento: "hospedagem", atendimentos: "hospedagens", exemploServico: "Diária de hospedagem" }],
  ["adestramento", "pet", "Adestrador", { profissional: "adestrador", profissionais: "adestradores", atendimento: "aula", atendimentos: "aulas", exemploServico: "Aula de adestramento", sugestoes: [s("Aula de adestramento", "Adestramento", 60, 120)] }],
  ["passeador", "pet", "Passeador de cães", { profissional: "passeador", profissionais: "passeadores", atendimento: "passeio", atendimentos: "passeios", exemploServico: "Passeio (30 min)", sugestoes: [s("Passeio (30 min)", "Passeio", 30, 30), s("Passeio (1 h)", "Passeio", 60, 50)] }],
  ["estetica_animal", "pet", "Estética animal", { profissional: "tosador", profissionais: "tosadores" }],
  // E. Educação
  ["idiomas", "educacao", "Escola de idiomas"],
  ["musica", "educacao", "Escola de música", { exemploServico: "Aula de violão" }],
  ["professor_particular", "educacao", "Professor particular", { estabelecimento: "espaço" }],
  ["reforco", "educacao", "Reforço escolar"],
  ["cursos", "educacao", "Cursos profissionalizantes", { estabelecimento: "centro", profissional: "instrutor", profissionais: "instrutores" }],
  ["centro_treinamento", "educacao", "Centro de treinamento", { estabelecimento: "centro", profissional: "instrutor", profissionais: "instrutores" }],
  ["aulas_particulares", "educacao", "Aulas particulares", { estabelecimento: "espaço" }],
  ["danca", "educacao", "Escola de dança", { exemploServico: "Aula de dança" }],
  ["artes", "educacao", "Escola de artes", { exemploServico: "Aula de pintura" }],
  ["formacao", "educacao", "Centro de formação", { estabelecimento: "centro" }],
  // F. Consultorias
  ["consultoria_empresarial", "consultoria", "Consultoria empresarial"],
  ["consultoria_financeira", "consultoria", "Consultoria financeira"],
  ["contabilidade", "consultoria", "Escritório de contabilidade", { profissional: "contador", profissionais: "contadores" }],
  ["advocacia", "consultoria", "Escritório de advocacia", { profissional: "advogado", profissionais: "advogados", atendimento: "consulta", atendimentos: "consultas", exemploServico: "Consulta jurídica" }],
  ["marketing", "consultoria", "Agência de marketing", { estabelecimento: "agência", profissional: "especialista", profissionais: "especialistas" }],
  ["publicidade", "consultoria", "Agência de publicidade", { estabelecimento: "agência", profissional: "especialista", profissionais: "especialistas" }],
  ["assessoria", "consultoria", "Assessoria", { profissional: "assessor", profissionais: "assessores" }],
  ["consultoria_ti", "consultoria", "Consultoria de tecnologia"],
  ["arquitetura", "consultoria", "Escritório de arquitetura", { profissional: "arquiteto", profissionais: "arquitetos" }],
  ["engenharia", "consultoria", "Serviços de engenharia", { profissional: "engenheiro", profissionais: "engenheiros" }],
  // G. Residencial
  ["limpeza", "residencial", "Empresa de limpeza", { profissional: "diarista", profissionais: "diaristas", atendimento: "limpeza", atendimentos: "limpezas", exemploServico: "Limpeza residencial", sugestoes: [s("Limpeza residencial", "Limpeza", 240, 200), s("Limpeza pós-obra", "Limpeza", 480, 500)] }],
  ["manutencao_residencial", "residencial", "Manutenção residencial"],
  ["eletricista", "residencial", "Eletricista", { profissional: "eletricista", profissionais: "eletricistas" }],
  ["encanador", "residencial", "Encanador", { profissional: "encanador", profissionais: "encanadores" }],
  ["refrigeracao", "residencial", "Técnico de refrigeração", { exemploServico: "Limpeza de ar-condicionado" }],
  ["instalacao", "residencial", "Serviços de instalação", { profissional: "instalador", profissionais: "instaladores" }],
  ["jardinagem", "residencial", "Jardinagem", { profissional: "jardineiro", profissionais: "jardineiros" }],
  ["dedetizacao", "residencial", "Dedetização", { exemploServico: "Dedetização residencial" }],
  ["pintura", "residencial", "Serviços de pintura", { profissional: "pintor", profissionais: "pintores" }],
  ["marcenaria", "residencial", "Marcenaria", { estabelecimento: "marcenaria", profissional: "marceneiro", profissionais: "marceneiros" }],
  ["assistencia_eletro", "residencial", "Assistência técnica de eletrodomésticos"],
  ["assistencia_info", "residencial", "Assistência de computadores e celulares", { estabelecimento: "assistência", atendimento: "atendimento", atendimentos: "atendimentos", exemploServico: "Troca de tela" }],
  // H. Eventos
  ["estudio_foto", "eventos", "Estúdio fotográfico", { profissional: "fotógrafo", profissionais: "fotógrafos" }],
  ["fotografo", "eventos", "Fotógrafo independente", { profissional: "fotógrafo", profissionais: "fotógrafos" }],
  ["audiovisual", "eventos", "Filmagem e produção audiovisual", { estabelecimento: "produtora", profissional: "videomaker", profissionais: "videomakers" }],
  ["estudio_gravacao", "eventos", "Estúdio de gravação", { profissional: "técnico de som", profissionais: "técnicos de som", exemploServico: "Hora de estúdio" }],
  ["organizacao_eventos", "eventos", "Organização de eventos", { estabelecimento: "empresa", atendimento: "evento", atendimentos: "eventos" }],
  ["cerimonial", "eventos", "Cerimonialista", { profissional: "cerimonialista", profissionais: "cerimonialistas", atendimento: "evento", atendimentos: "eventos" }],
  ["decoracao", "eventos", "Serviços de decoração", { profissional: "decorador", profissionais: "decoradores", atendimento: "evento", atendimentos: "eventos" }],
  ["dj", "eventos", "DJ", { profissional: "DJ", profissionais: "DJs", atendimento: "evento", atendimentos: "eventos" }],
  ["producao_eventos", "eventos", "Produtor de eventos", { estabelecimento: "produtora", profissional: "produtor", profissionais: "produtores", atendimento: "evento", atendimentos: "eventos" }],
  // I. Moda
  ["alfaiataria", "moda", "Alfaiataria", { estabelecimento: "alfaiataria", profissional: "alfaiate", profissionais: "alfaiates" }],
  ["costura", "moda", "Costureira", { profissional: "costureira", profissionais: "costureiras" }],
  ["atelie", "moda", "Ateliê de roupas"],
  ["ajustes", "moda", "Ajustes e consertos"],
  ["lavanderia", "moda", "Lavanderia", { estabelecimento: "lavanderia", exemploServico: "Lavagem de peças" }],
  ["personalizacao", "moda", "Ateliê de personalização"],
  ["consultoria_imagem", "moda", "Consultoria de imagem", { estabelecimento: "estúdio", profissional: "consultor", profissionais: "consultores", atendimento: "sessão", atendimentos: "sessões" }],
  ["personal_stylist", "moda", "Personal stylist", { estabelecimento: "estúdio", profissional: "stylist", profissionais: "stylists", atendimento: "sessão", atendimentos: "sessões" }],
  // J. Outro (id antigo "outros" preservado)
  ["outros", "outro", "Outro segmento"],
];

export const SEGMENTOS: Record<Segmento, Termos> = Object.fromEntries(
  CATALOGO.map(([id, perfil, rotulo, extra]) => [id, { ...PERFIS[perfil], ...extra, segmento: id, perfil, rotulo }]),
);

export const LISTA_SEGMENTOS: Termos[] = Object.values(SEGMENTOS);
export const SEGMENTO_OUTRO = "outros";

/** Segmentos agrupados por categoria, na ordem do catálogo. */
export const CATEGORIAS: { perfil: Perfil; categoria: string; segmentos: Termos[] }[] = (Object.keys(PERFIS) as Perfil[])
  .map((p) => ({ perfil: p, categoria: PERFIS[p].categoria, segmentos: LISTA_SEGMENTOS.filter((x) => x.perfil === p) }))
  .filter((c) => c.segmentos.length > 0);

export function termos(segmento?: string | null): Termos {
  return SEGMENTOS[segmento ?? "barbearia"] ?? SEGMENTOS["barbearia"]!;
}

/** Nome exibido do segmento; usa o texto livre quando for "Outro segmento". */
export function nomeSegmento(segmento?: string | null, outro?: string | null): string {
  return segmento === SEGMENTO_OUTRO && outro?.trim() ? outro.trim() : termos(segmento).rotulo;
}

const sem = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function buscarSegmentos(q: string): Termos[] {
  const b = sem(q.trim());
  if (!b) return LISTA_SEGMENTOS;
  return LISTA_SEGMENTOS.filter((x) => sem(`${x.rotulo} ${x.categoria} ${x.profissional}`).includes(b));
}

/** Primeira letra maiúscula. */
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
