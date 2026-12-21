export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      agendamentos: {
        Row: {
          barbearia_id: string
          barbeiro_id: string | null
          cliente: string
          cliente_whatsapp: string
          comissao_base: number | null
          comissao_paga_em: string | null
          comissao_percentual: number | null
          comissao_valor: number | null
          created_at: string
          data_hora: string
          encaixe: boolean
          fim: string | null
          forma_pagamento: string | null
          id: string
          inicio: string | null
          lido: boolean
          origem: string | null
          produto_custo: number | null
          produto_id: string | null
          produto_preco: number | null
          servico_id: string | null
          status: string
          total: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          barbeiro_id?: string | null
          cliente: string
          cliente_whatsapp?: string
          comissao_base?: number | null
          comissao_paga_em?: string | null
          comissao_percentual?: number | null
          comissao_valor?: number | null
          created_at?: string
          data_hora: string
          encaixe?: boolean
          fim?: string | null
          forma_pagamento?: string | null
          id?: string
          inicio?: string | null
          lido?: boolean
          origem?: string | null
          produto_custo?: number | null
          produto_id?: string | null
          produto_preco?: number | null
          servico_id?: string | null
          status?: string
          total?: number
        }
        Update: {
          barbearia_id?: string
          barbeiro_id?: string | null
          cliente?: string
          cliente_whatsapp?: string
          comissao_base?: number | null
          comissao_paga_em?: string | null
          comissao_percentual?: number | null
          comissao_valor?: number | null
          created_at?: string
          data_hora?: string
          encaixe?: boolean
          fim?: string | null
          forma_pagamento?: string | null
          id?: string
          inicio?: string | null
          lido?: boolean
          origem?: string | null
          produto_custo?: number | null
          produto_id?: string | null
          produto_preco?: number | null
          servico_id?: string | null
          status?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "agendamentos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agendamentos_barbeiro_id_fkey"
            columns: ["barbeiro_id"]
            isOneToOne: false
            referencedRelation: "barbeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agendamentos_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agendamentos_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      assinaturas: {
        Row: {
          barbearia_id: string
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          environment: string
          id: string
          past_due_desde: string | null
          plano: string
          price_id: string | null
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          trial_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          environment?: string
          id?: string
          past_due_desde?: string | null
          plano?: string
          price_id?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          barbearia_id?: string
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          environment?: string
          id?: string
          past_due_desde?: string | null
          plano?: string
          price_id?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assinaturas_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: true
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      automacao_envios: {
        Row: {
          agendamento_id: string | null
          barbearia_id: string
          canal: string
          cliente_id: string | null
          created_at: string
          erro: string | null
          id: string
          mensagem_id: string | null
          status: string
          telefone: string
          texto: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          agendamento_id?: string | null
          barbearia_id: string
          canal?: string
          cliente_id?: string | null
          created_at?: string
          erro?: string | null
          id?: string
          mensagem_id?: string | null
          status?: string
          telefone: string
          texto: string
          tipo: string
        }
        Update: {
          agendamento_id?: string | null
          barbearia_id?: string
          canal?: string
          cliente_id?: string | null
          created_at?: string
          erro?: string | null
          id?: string
          mensagem_id?: string | null
          status?: string
          telefone?: string
          texto?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "automacao_envios_agendamento_id_fkey"
            columns: ["agendamento_id"]
            isOneToOne: false
            referencedRelation: "agendamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automacao_envios_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automacao_envios_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      automacoes: {
        Row: {
          ativo: boolean
          barbearia_id: string
          dias: number
          intervalo_dias: number
          janela_fim: number
          janela_inicio: number
          texto: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          barbearia_id: string
          dias?: number
          intervalo_dias?: number
          janela_fim?: number
          janela_inicio?: number
          texto?: string
          tipo: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          barbearia_id?: string
          dias?: number
          intervalo_dias?: number
          janela_fim?: number
          janela_inicio?: number
          texto?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automacoes_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      barbearias: {
        Row: {
          aniversario_publico: boolean
          antecedencia_max_dias: number
          antecedencia_min: number
          banner: string
          cartao_presente_publico: boolean
          cartao_presente_valores: number[]
          cor_destaque: string
          created_at: string
          endereco: string
          fidelidade_ativa: boolean
          fidelidade_inicio: string | null
          fidelidade_mensagens: boolean
          fidelidade_meta: number
          fidelidade_recompensa: string
          foto_cliente_publica: boolean
          fuso: string
          google_place_id: string | null
          id: string
          limite_tentativas_hora: number
          localizacao_endereco: string | null
          logo: string
          max_agendamentos_abertos: number
          modulos: string[] | null
          nome: string
          owner_id: string | null
          passo_grade: number
          plano: string
          prazo_cancelamento_min: number
          recencia_ativo_dias: number
          recencia_risco_dias: number
          redes_sociais: NonNullable<Json>
          segmento: string
          segmento_outro: string | null
          slug: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          aniversario_publico?: boolean
          antecedencia_max_dias?: number
          antecedencia_min?: number
          banner?: string
          cartao_presente_publico?: boolean
          cartao_presente_valores?: number[]
          cor_destaque?: string
          created_at?: string
          endereco?: string
          fidelidade_ativa?: boolean
          fidelidade_inicio?: string | null
          fidelidade_mensagens?: boolean
          fidelidade_meta?: number
          fidelidade_recompensa?: string
          foto_cliente_publica?: boolean
          fuso?: string
          google_place_id?: string | null
          id?: string
          limite_tentativas_hora?: number
          localizacao_endereco?: string | null
          logo?: string
          max_agendamentos_abertos?: number
          modulos?: string[] | null
          nome: string
          owner_id?: string | null
          passo_grade?: number
          plano?: string
          prazo_cancelamento_min?: number
          recencia_ativo_dias?: number
          recencia_risco_dias?: number
          redes_sociais?: NonNullable<Json>
          segmento?: string
          segmento_outro?: string | null
          slug: string
          whatsapp?: string
        }
        Update: {
          aniversario_publico?: boolean
          antecedencia_max_dias?: number
          antecedencia_min?: number
          banner?: string
          cartao_presente_publico?: boolean
          cartao_presente_valores?: number[]
          cor_destaque?: string
          created_at?: string
          endereco?: string
          fidelidade_ativa?: boolean
          fidelidade_inicio?: string | null
          fidelidade_mensagens?: boolean
          fidelidade_meta?: number
          fidelidade_recompensa?: string
          foto_cliente_publica?: boolean
          fuso?: string
          google_place_id?: string | null
          id?: string
          limite_tentativas_hora?: number
          localizacao_endereco?: string | null
          logo?: string
          max_agendamentos_abertos?: number
          modulos?: string[] | null
          nome?: string
          owner_id?: string | null
          passo_grade?: number
          plano?: string
          prazo_cancelamento_min?: number
          recencia_ativo_dias?: number
          recencia_risco_dias?: number
          redes_sociais?: NonNullable<Json>
          segmento?: string
          segmento_outro?: string | null
          slug?: string
          whatsapp?: string
        }
        Relationships: []
      }
      barbeiro_horarios: {
        Row: {
          barbearia_id: string
          barbeiro_id: string
          created_at: string
          dia_semana: number
          fim: string
          id: string
          inicio: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          barbeiro_id: string
          created_at?: string
          dia_semana: number
          fim: string
          id?: string
          inicio: string
        }
        Update: {
          barbearia_id?: string
          barbeiro_id?: string
          created_at?: string
          dia_semana?: number
          fim?: string
          id?: string
          inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "barbeiro_horarios_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "barbeiro_horarios_barbeiro_id_fkey"
            columns: ["barbeiro_id"]
            isOneToOne: false
            referencedRelation: "barbeiros"
            referencedColumns: ["id"]
          },
        ]
      }
      barbeiro_servicos: {
        Row: {
          barbearia_id: string
          barbeiro_id: string
          created_at: string
          preco: number | null
          servico_id: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          barbeiro_id: string
          created_at?: string
          preco?: number | null
          servico_id: string
        }
        Update: {
          barbearia_id?: string
          barbeiro_id?: string
          created_at?: string
          preco?: number | null
          servico_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "barbeiro_servicos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "barbeiro_servicos_barbeiro_id_fkey"
            columns: ["barbeiro_id"]
            isOneToOne: false
            referencedRelation: "barbeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "barbeiro_servicos_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      barbeiros: {
        Row: {
          ativo: boolean
          avaliacao: number
          barbearia_id: string
          comissao_percentual: number
          created_at: string
          especialidades: string[]
          foto: string
          horarios: string
          id: string
          nome: string
          portfolio: string[]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          avaliacao?: number
          barbearia_id: string
          comissao_percentual?: number
          created_at?: string
          especialidades?: string[]
          foto?: string
          horarios?: string
          id?: string
          nome: string
          portfolio?: string[]
          user_id?: string | null
        }
        Update: {
          ativo?: boolean
          avaliacao?: number
          barbearia_id?: string
          comissao_percentual?: number
          created_at?: string
          especialidades?: string[]
          foto?: string
          horarios?: string
          id?: string
          nome?: string
          portfolio?: string[]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "barbeiros_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      bloqueios: {
        Row: {
          barbearia_id: string
          created_at: string
          data: string
          hora: string | null
          id: string
          motivo: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          created_at?: string
          data: string
          hora?: string | null
          id?: string
          motivo?: string
        }
        Update: {
          barbearia_id?: string
          created_at?: string
          data?: string
          hora?: string | null
          id?: string
          motivo?: string
        }
        Relationships: [
          {
            foreignKeyName: "bloqueios_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      cartao_usos: {
        Row: {
          barbearia_id: string
          cartao_id: string
          created_at: string
          descricao: string
          id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          cartao_id: string
          created_at?: string
          descricao?: string
          id?: string
          valor: number
        }
        Update: {
          barbearia_id?: string
          cartao_id?: string
          created_at?: string
          descricao?: string
          id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "cartao_usos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cartao_usos_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "cartoes_presente"
            referencedColumns: ["id"]
          },
        ]
      }
      cartoes_presente: {
        Row: {
          barbearia_id: string
          codigo: string
          comprador: string
          created_at: string
          forma_pagamento: string | null
          id: string
          mensagem: string
          presenteado: string
          saldo: number
          status: string
          validade: string | null
          valor: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          codigo?: string
          comprador?: string
          created_at?: string
          forma_pagamento?: string | null
          id?: string
          mensagem?: string
          presenteado: string
          saldo: number
          status?: string
          validade?: string | null
          valor: number
        }
        Update: {
          barbearia_id?: string
          codigo?: string
          comprador?: string
          created_at?: string
          forma_pagamento?: string | null
          id?: string
          mensagem?: string
          presenteado?: string
          saldo?: number
          status?: string
          validade?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "cartoes_presente_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      clientes: {
        Row: {
          aniversario: string | null
          aniversario_origem: string | null
          barbearia_id: string
          consentimento_em: string | null
          consentimento_origem: string | null
          created_at: string
          foto: string | null
          gasto_total: number
          id: string
          nome: string
          optout: boolean
          optout_em: string | null
          ultimo_corte: string
          visitas: number
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          aniversario?: string | null
          aniversario_origem?: string | null
          barbearia_id: string
          consentimento_em?: string | null
          consentimento_origem?: string | null
          created_at?: string
          foto?: string | null
          gasto_total?: number
          id?: string
          nome: string
          optout?: boolean
          optout_em?: string | null
          ultimo_corte?: string
          visitas?: number
          whatsapp?: string
        }
        Update: {
          aniversario?: string | null
          aniversario_origem?: string | null
          barbearia_id?: string
          consentimento_em?: string | null
          consentimento_origem?: string | null
          created_at?: string
          foto?: string | null
          gasto_total?: number
          id?: string
          nome?: string
          optout?: boolean
          optout_em?: string | null
          ultimo_corte?: string
          visitas?: number
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      clube_plano_servicos: {
        Row: {
          barbearia_id: string
          plano_id: string
          quantidade: number | null
          servico_id: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          plano_id: string
          quantidade?: number | null
          servico_id: string
        }
        Update: {
          barbearia_id?: string
          plano_id?: string
          quantidade?: number | null
          servico_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clube_plano_servicos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clube_plano_servicos_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "clube_planos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clube_plano_servicos_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      clube_planos: {
        Row: {
          ativo: boolean
          barbearia_id: string
          created_at: string
          descricao: string
          duracao_dias: number
          id: string
          nome: string
          preco: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          barbearia_id: string
          created_at?: string
          descricao?: string
          duracao_dias?: number
          id?: string
          nome: string
          preco: number
          tipo: string
        }
        Update: {
          ativo?: boolean
          barbearia_id?: string
          created_at?: string
          descricao?: string
          duracao_dias?: number
          id?: string
          nome?: string
          preco?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "clube_planos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      clube_usos: {
        Row: {
          barbearia_id: string
          created_at: string
          id: string
          servico_id: string | null
          venda_id: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          created_at?: string
          id?: string
          servico_id?: string | null
          venda_id: string
        }
        Update: {
          barbearia_id?: string
          created_at?: string
          id?: string
          servico_id?: string | null
          venda_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clube_usos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clube_usos_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clube_usos_venda_id_fkey"
            columns: ["venda_id"]
            isOneToOne: false
            referencedRelation: "clube_vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      clube_vendas: {
        Row: {
          barbearia_id: string
          cliente_id: string | null
          cliente_nome: string
          created_at: string
          forma_pagamento: string | null
          id: string
          inicio: string
          itens: NonNullable<Json>
          numero: number
          plano_id: string | null
          plano_nome: string
          preco: number
          renovacao_de: string | null
          status: string
          tipo: string
          validade: string | null
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          cliente_id?: string | null
          cliente_nome: string
          created_at?: string
          forma_pagamento?: string | null
          id?: string
          inicio?: string
          itens?: NonNullable<Json>
          numero?: number
          plano_id?: string | null
          plano_nome?: string
          preco?: number
          renovacao_de?: string | null
          status?: string
          tipo?: string
          validade?: string | null
        }
        Update: {
          barbearia_id?: string
          cliente_id?: string | null
          cliente_nome?: string
          created_at?: string
          forma_pagamento?: string | null
          id?: string
          inicio?: string
          itens?: NonNullable<Json>
          numero?: number
          plano_id?: string | null
          plano_nome?: string
          preco?: number
          renovacao_de?: string | null
          status?: string
          tipo?: string
          validade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clube_vendas_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clube_vendas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clube_vendas_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "clube_planos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clube_vendas_renovacao_de_fkey"
            columns: ["renovacao_de"]
            isOneToOne: false
            referencedRelation: "clube_vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      comissao_pagamentos: {
        Row: {
          barbearia_id: string
          barbeiro_id: string | null
          created_at: string
          fim: string
          id: string
          inicio: string
          pago_por: string | null
          quantidade: number
          valor: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          barbeiro_id?: string | null
          created_at?: string
          fim: string
          id?: string
          inicio: string
          pago_por?: string | null
          quantidade: number
          valor: number
        }
        Update: {
          barbearia_id?: string
          barbeiro_id?: string | null
          created_at?: string
          fim?: string
          id?: string
          inicio?: string
          pago_por?: string | null
          quantidade?: number
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "comissao_pagamentos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comissao_pagamentos_barbeiro_id_fkey"
            columns: ["barbeiro_id"]
            isOneToOne: false
            referencedRelation: "barbeiros"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracao_sistema: {
        Row: {
          acesso_livre: boolean
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acesso_livre?: boolean
          id?: boolean
          updated_at?: string
        }
        Update: {
          acesso_livre?: boolean
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      conversas: {
        Row: {
          barbearia_id: string
          canal: string
          created_at: string
          erros_seguidos: number
          handoff_visto: boolean
          id: string
          motivo_handoff: string | null
          status: string
          telefone: string
          ultima_msg_cliente_em: string | null
          ultima_msg_em: string
          wa_id: string | null
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          canal: string
          created_at?: string
          erros_seguidos?: number
          handoff_visto?: boolean
          id?: string
          motivo_handoff?: string | null
          status?: string
          telefone: string
          ultima_msg_cliente_em?: string | null
          ultima_msg_em?: string
          wa_id?: string | null
        }
        Update: {
          barbearia_id?: string
          canal?: string
          created_at?: string
          erros_seguidos?: number
          handoff_visto?: boolean
          id?: string
          motivo_handoff?: string | null
          status?: string
          telefone?: string
          ultima_msg_cliente_em?: string | null
          ultima_msg_em?: string
          wa_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversas_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      despesas: {
        Row: {
          barbearia_id: string
          categoria: string
          created_at: string
          data: string
          descricao: string
          id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          categoria?: string
          created_at?: string
          data: string
          descricao?: string
          id?: string
          valor: number
        }
        Update: {
          barbearia_id?: string
          categoria?: string
          created_at?: string
          data?: string
          descricao?: string
          id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "despesas_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      fidelidade_resgates: {
        Row: {
          barbearia_id: string
          cliente_id: string | null
          cliente_nome: string
          created_at: string
          criado_por: string | null
          id: string
          pontos: number
          recompensa: string
          servico_id: string | null
          servico_nome: string | null
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          cliente_id?: string | null
          cliente_nome: string
          created_at?: string
          criado_por?: string | null
          id?: string
          pontos: number
          recompensa: string
          servico_id?: string | null
          servico_nome?: string | null
          whatsapp: string
        }
        Update: {
          barbearia_id?: string
          cliente_id?: string | null
          cliente_nome?: string
          created_at?: string
          criado_por?: string | null
          id?: string
          pontos?: number
          recompensa?: string
          servico_id?: string | null
          servico_nome?: string | null
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "fidelidade_resgates_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fidelidade_resgates_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fidelidade_resgates_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      folgas: {
        Row: {
          barbearia_id: string
          barbeiro_id: string | null
          created_at: string
          fim: string
          id: string
          inicio: string
          motivo: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          barbeiro_id?: string | null
          created_at?: string
          fim: string
          id?: string
          inicio: string
          motivo?: string
        }
        Update: {
          barbearia_id?: string
          barbeiro_id?: string | null
          created_at?: string
          fim?: string
          id?: string
          inicio?: string
          motivo?: string
        }
        Relationships: [
          {
            foreignKeyName: "folgas_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "folgas_barbeiro_id_fkey"
            columns: ["barbeiro_id"]
            isOneToOne: false
            referencedRelation: "barbeiros"
            referencedColumns: ["id"]
          },
        ]
      }
      horarios: {
        Row: {
          ativo: boolean
          barbearia_id: string
          created_at: string
          dia_semana: number
          fim: string
          id: string
          inicio: string
          intervalo: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          barbearia_id: string
          created_at?: string
          dia_semana: number
          fim?: string
          id?: string
          inicio?: string
          intervalo?: number
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          barbearia_id?: string
          created_at?: string
          dia_semana?: number
          fim?: string
          id?: string
          inicio?: string
          intervalo?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "horarios_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_chamadas: {
        Row: {
          barbearia_id: string
          conversa_id: string | null
          created_at: string
          entrada: Json | null
          id: string
          nome: string
          ok: boolean
          saida: Json | null
          tipo: string
          tokens_entrada: number
          tokens_saida: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          conversa_id?: string | null
          created_at?: string
          entrada?: Json | null
          id?: string
          nome: string
          ok?: boolean
          saida?: Json | null
          tipo: string
          tokens_entrada?: number
          tokens_saida?: number
        }
        Update: {
          barbearia_id?: string
          conversa_id?: string | null
          created_at?: string
          entrada?: Json | null
          id?: string
          nome?: string
          ok?: boolean
          saida?: Json | null
          tipo?: string
          tokens_entrada?: number
          tokens_saida?: number
        }
        Relationships: [
          {
            foreignKeyName: "ia_chamadas_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ia_chamadas_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "conversas"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_config: {
        Row: {
          ativo: boolean
          barbearia_id: string
          mensagem_handoff: string
          nome_atendente: string
          regras_extras: string
          saudacao: string
          tom: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          barbearia_id: string
          mensagem_handoff?: string
          nome_atendente?: string
          regras_extras?: string
          saudacao?: string
          tom?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          barbearia_id?: string
          mensagem_handoff?: string
          nome_atendente?: string
          regras_extras?: string
          saudacao?: string
          tom?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ia_config_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: true
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_uso_mensal: {
        Row: {
          barbearia_id: string
          conversas: number
          cota_avisada: boolean
          mes: string
          tokens: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          conversas?: number
          cota_avisada?: boolean
          mes: string
          tokens?: number
        }
        Update: {
          barbearia_id?: string
          conversas?: number
          cota_avisada?: boolean
          mes?: string
          tokens?: number
        }
        Relationships: [
          {
            foreignKeyName: "ia_uso_mensal_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      lembretes: {
        Row: {
          agendamento_id: string
          barbearia_id: string
          canal: string
          enviado_em: string
          erro: string | null
          horas: number
          id: string
          status: string
          tipo: string
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          agendamento_id: string
          barbearia_id: string
          canal: string
          enviado_em?: string
          erro?: string | null
          horas: number
          id?: string
          status?: string
          tipo?: string
          wa_message_id?: string | null
        }
        Update: {
          agendamento_id?: string
          barbearia_id?: string
          canal?: string
          enviado_em?: string
          erro?: string | null
          horas?: number
          id?: string
          status?: string
          tipo?: string
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lembretes_agendamento_id_fkey"
            columns: ["agendamento_id"]
            isOneToOne: false
            referencedRelation: "agendamentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lembretes_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      lembretes_programados: {
        Row: {
          ativo: boolean
          barbearia_id: string
          cliente_id: string
          created_at: string
          criado_por: string | null
          dia_mes: number | null
          dia_semana: number | null
          frequencia: string
          hora: string
          id: string
          proximo_envio: string
          texto: string
          ultimo_envio: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          barbearia_id: string
          cliente_id: string
          created_at?: string
          criado_por?: string | null
          dia_mes?: number | null
          dia_semana?: number | null
          frequencia: string
          hora?: string
          id?: string
          proximo_envio?: string
          texto: string
          ultimo_envio?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          barbearia_id?: string
          cliente_id?: string
          created_at?: string
          criado_por?: string | null
          dia_mes?: number | null
          dia_semana?: number | null
          frequencia?: string
          hora?: string
          id?: string
          proximo_envio?: string
          texto?: string
          ultimo_envio?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lembretes_programados_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lembretes_programados_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
        ]
      }
      mensagens: {
        Row: {
          barbearia_id: string
          conteudo: string
          conversa_id: string
          created_at: string
          erro_envio: string | null
          id: string
          papel: string
          status_entrega: string | null
          wa_message_id: string | null
          wa_saida_id: string | null
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          conteudo: string
          conversa_id: string
          created_at?: string
          erro_envio?: string | null
          id?: string
          papel: string
          status_entrega?: string | null
          wa_message_id?: string | null
          wa_saida_id?: string | null
        }
        Update: {
          barbearia_id?: string
          conteudo?: string
          conversa_id?: string
          created_at?: string
          erro_envio?: string | null
          id?: string
          papel?: string
          status_entrega?: string | null
          wa_message_id?: string | null
          wa_saida_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mensagens_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mensagens_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "conversas"
            referencedColumns: ["id"]
          },
        ]
      }
      painel_prefs: {
        Row: {
          barbearia_id: string
          chave: string
          updated_at: string
          user_id: string
          valor: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          chave: string
          updated_at?: string
          user_id: string
          valor?: NonNullable<Json>
        }
        Update: {
          barbearia_id?: string
          chave?: string
          updated_at?: string
          user_id?: string
          valor?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "painel_prefs_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_itens: {
        Row: {
          barbearia_id: string
          barbeiro_id: string | null
          custo: number | null
          id: string
          pedido_id: string
          preco: number
          produto_id: string | null
          quantidade: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          barbeiro_id?: string | null
          custo?: number | null
          id?: string
          pedido_id: string
          preco?: number
          produto_id?: string | null
          quantidade?: number
        }
        Update: {
          barbearia_id?: string
          barbeiro_id?: string | null
          custo?: number | null
          id?: string
          pedido_id?: string
          preco?: number
          produto_id?: string | null
          quantidade?: number
        }
        Relationships: [
          {
            foreignKeyName: "pedido_itens_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_itens_barbeiro_id_fkey"
            columns: ["barbeiro_id"]
            isOneToOne: false
            referencedRelation: "barbeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_itens_pedido_id_fkey"
            columns: ["pedido_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedido_itens_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      pedidos: {
        Row: {
          barbearia_id: string
          barbeiro_id: string | null
          cliente: string
          cliente_whatsapp: string
          created_at: string
          entrega: string | null
          etapa: string | null
          forma_pagamento: string | null
          id: string
          lido: boolean
          numero: number
          origem: string
          status: string
          total: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          barbeiro_id?: string | null
          cliente?: string
          cliente_whatsapp?: string
          created_at?: string
          entrega?: string | null
          etapa?: string | null
          forma_pagamento?: string | null
          id?: string
          lido?: boolean
          numero?: number
          origem?: string
          status?: string
          total?: number
        }
        Update: {
          barbearia_id?: string
          barbeiro_id?: string | null
          cliente?: string
          cliente_whatsapp?: string
          created_at?: string
          entrega?: string | null
          etapa?: string | null
          forma_pagamento?: string | null
          id?: string
          lido?: boolean
          numero?: number
          origem?: string
          status?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_barbeiro_id_fkey"
            columns: ["barbeiro_id"]
            isOneToOne: false
            referencedRelation: "barbeiros"
            referencedColumns: ["id"]
          },
        ]
      }
      planos_limites: {
        Row: {
          atendente_ia: boolean
          comissao_automatica: boolean
          dias_trial: number
          ia_conversas_mes: number
          max_barbeiros: number | null
          multi_unidades: boolean
          nome: string
          plano: string
          relatorios: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atendente_ia?: boolean
          comissao_automatica?: boolean
          dias_trial?: number
          ia_conversas_mes?: number
          max_barbeiros?: number | null
          multi_unidades?: boolean
          nome: string
          plano: string
          relatorios?: boolean
          updated_at?: string
        }
        Update: {
          atendente_ia?: boolean
          comissao_automatica?: boolean
          dias_trial?: number
          ia_conversas_mes?: number
          max_barbeiros?: number | null
          multi_unidades?: boolean
          nome?: string
          plano?: string
          relatorios?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      produtos: {
        Row: {
          barbearia_id: string
          barbeiro_responsavel_id: string | null
          categoria: string
          comissao_barbeiro: number
          created_at: string
          descricao: string
          estoque: number
          estoque_minimo: number
          foto: string
          fotos: string[]
          id: string
          nome: string
          preco: number
          preco_custo: number
          preco_promocional: number | null
          promocao_fim: string | null
          promocao_inicio: string | null
          servicos_relacionados: string[]
          preco_efetivo_produto: number | null
        }
        ComputedFields: "preco_efetivo_produto"
        Insert: {
          barbearia_id: string
          barbeiro_responsavel_id?: string | null
          categoria?: string
          comissao_barbeiro?: number
          created_at?: string
          descricao?: string
          estoque?: number
          estoque_minimo?: number
          foto?: string
          fotos?: string[]
          id?: string
          nome: string
          preco?: number
          preco_custo?: number
          preco_promocional?: number | null
          promocao_fim?: string | null
          promocao_inicio?: string | null
          servicos_relacionados?: string[]
        }
        Update: {
          barbearia_id?: string
          barbeiro_responsavel_id?: string | null
          categoria?: string
          comissao_barbeiro?: number
          created_at?: string
          descricao?: string
          estoque?: number
          estoque_minimo?: number
          foto?: string
          fotos?: string[]
          id?: string
          nome?: string
          preco?: number
          preco_custo?: number
          preco_promocional?: number | null
          promocao_fim?: string | null
          promocao_inicio?: string | null
          servicos_relacionados?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "produtos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produtos_barbeiro_responsavel_id_fkey"
            columns: ["barbeiro_responsavel_id"]
            isOneToOne: false
            referencedRelation: "barbeiros"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id: string
          nome?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          nome?: string
        }
        Relationships: []
      }
      push_inscricoes: {
        Row: {
          auth: string
          barbearia_id: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
        }
        ComputedFields: never
        Insert: {
          auth?: string
          barbearia_id: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh?: string
        }
        Update: {
          auth?: string
          barbearia_id?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_inscricoes_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      servicos: {
        Row: {
          barbearia_id: string
          categoria: string
          created_at: string
          duracao: number
          id: string
          margem_min: number
          nome: string
          preco: number
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          categoria?: string
          created_at?: string
          duracao?: number
          id?: string
          margem_min?: number
          nome: string
          preco?: number
        }
        Update: {
          barbearia_id?: string
          categoria?: string
          created_at?: string
          duracao?: number
          id?: string
          margem_min?: number
          nome?: string
          preco?: number
        }
        Relationships: [
          {
            foreignKeyName: "servicos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_eventos: {
        Row: {
          ambiente: string
          id: string
          processado_em: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          ambiente: string
          id: string
          processado_em?: string
          tipo: string
        }
        Update: {
          ambiente?: string
          id?: string
          processado_em?: string
          tipo?: string
        }
        Relationships: []
      }
      tentativas_agendamento: {
        Row: {
          barbearia_id: string
          chave: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id: string
          chave: string
          created_at?: string
          id?: string
        }
        Update: {
          barbearia_id?: string
          chave?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tentativas_agendamento_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_config: {
        Row: {
          alerta_pagamento: string | null
          alerta_pagamento_em: string | null
          ativo: boolean
          barbearia_id: string
          idioma_template: string
          lembrete_horas: number[]
          metodo: string
          numero_exibicao: string | null
          phone_number_id: string
          retencao_dias: number
          template_aviso: string
          template_lembrete: string
          template_retomada: string
          token_cifrado: string
          ultimo_erro: string | null
          updated_at: string
          verificado_em: string | null
          waba_id: string
        }
        ComputedFields: never
        Insert: {
          alerta_pagamento?: string | null
          alerta_pagamento_em?: string | null
          ativo?: boolean
          barbearia_id: string
          idioma_template?: string
          lembrete_horas?: number[]
          metodo?: string
          numero_exibicao?: string | null
          phone_number_id: string
          retencao_dias?: number
          template_aviso?: string
          template_lembrete?: string
          template_retomada?: string
          token_cifrado: string
          ultimo_erro?: string | null
          updated_at?: string
          verificado_em?: string | null
          waba_id: string
        }
        Update: {
          alerta_pagamento?: string | null
          alerta_pagamento_em?: string | null
          ativo?: boolean
          barbearia_id?: string
          idioma_template?: string
          lembrete_horas?: number[]
          metodo?: string
          numero_exibicao?: string | null
          phone_number_id?: string
          retencao_dias?: number
          template_aviso?: string
          template_lembrete?: string
          template_retomada?: string
          token_cifrado?: string
          ultimo_erro?: string | null
          updated_at?: string
          verificado_em?: string | null
          waba_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_config_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: true
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_eventos: {
        Row: {
          barbearia_id: string | null
          chave: string
          erro: string | null
          id: string
          payload: NonNullable<Json>
          phone_number_id: string | null
          processado_em: string | null
          recebido_em: string
          tentativas: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          barbearia_id?: string | null
          chave: string
          erro?: string | null
          id?: string
          payload: NonNullable<Json>
          phone_number_id?: string | null
          processado_em?: string | null
          recebido_em?: string
          tentativas?: number
          tipo: string
        }
        Update: {
          barbearia_id?: string | null
          chave?: string
          erro?: string | null
          id?: string
          payload?: NonNullable<Json>
          phone_number_id?: string | null
          processado_em?: string | null
          recebido_em?: string
          tentativas?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_eventos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_modelos: {
        Row: {
          atualizado_em: string
          barbearia_id: string
          meta_id: string | null
          motivo: string | null
          nome: string
          status: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          barbearia_id: string
          meta_id?: string | null
          motivo?: string | null
          nome: string
          status?: string
          versao?: number
        }
        Update: {
          atualizado_em?: string
          barbearia_id?: string
          meta_id?: string | null
          motivo?: string | null
          nome?: string
          status?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_modelos_barbearia_id_fkey"
            columns: ["barbearia_id"]
            isOneToOne: false
            referencedRelation: "barbearias"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _cliente_pode_alterar: {
        Args: {
          _id: string
          _segredo: string
          _telefone: string
          _token: string
        }
        Returns: Json
      }
      _criar_agendamento: {
        Args: {
          _barbearia_id: string
          _barbeiro_id: string
          _cliente: string
          _data_hora: string
          _encaixe: boolean
          _produto_id: string
          _servico_id: string
          _status: string
          _whatsapp: string
        }
        Returns: Json
      }
      _data_aniversario: {
        Args: { _dia: number; _mes: number }
        Returns: string
      }
      _horarios_livres: {
        Args: {
          _barbearia_id: string
          _barbeiro_id: string
          _data: string
          _ignorar?: string
          _servico_id: string
        }
        Returns: {
          barbeiro_id: string
          horario: string
          inicio: string
        }[]
      }
      _proximo_aniversario: {
        Args: { _aniv: string; _hoje: string }
        Returns: number
      }
      _proximo_lembrete: {
        Args: {
          _apos: string
          _dia_mes: number
          _dia_semana: number
          _freq: string
          _fuso: string
          _hora: string
        }
        Returns: string
      }
      _remarcar_agendamento: {
        Args: { _data_hora: string; _encaixe: boolean; _id: string }
        Returns: Json
      }
      _verificar_token: {
        Args: { _segredo: string; _token: string }
        Returns: string
      }
      acesso_barbearia: { Args: { _id: string }; Returns: string }
      acesso_livre: { Args: Record<PropertyKey, never>; Returns: boolean }
      agenda_validar_slot: {
        Args: {
          _barbearia_id: string
          _barbeiro_id: string
          _data_hora: string
        }
        Returns: string
      }
      agendar_publico: {
        Args: {
          _barbeiro_id: string
          _chave_ip: string
          _cliente: string
          _data_hora: string
          _produto_id: string
          _servico_id: string
          _slug: string
          _whatsapp: string
        }
        Returns: Json
      }
      aniversariantes: { Args: { _periodo?: string }; Returns: Json }
      aniversario_pendente_por_token: {
        Args: { _segredo: string; _token: string }
        Returns: boolean
      }
      aniversario_por_token: {
        Args: { _dia: number; _mes: number; _segredo: string; _token: string }
        Returns: boolean
      }
      automacoes_candidatos: {
        Args: { _limite?: number }
        Returns: {
          agendamento_id: string
          barbearia: string
          barbearia_id: string
          barbeiro: string
          cliente_id: string
          dias: number
          nome: string
          telefone: string
          texto: string
          tipo: string
        }[]
      }
      buscar_horarios: {
        Args: {
          _barbearia_id: string
          _barbeiro_id: string
          _data: string
          _servico_id: string
        }
        Returns: {
          barbeiros: string[]
          horario: string
          inicio: string
        }[]
      }
      buscar_horarios_publico: {
        Args: {
          _barbeiro_id: string
          _data: string
          _servico_id: string
          _slug: string
        }
        Returns: {
          barbeiros: string[]
          horario: string
          inicio: string
        }[]
      }
      cancelar_agendamento: {
        Args: {
          _id: string
          _segredo: string
          _telefone: string
          _token: string
        }
        Returns: Json
      }
      catalogo_publico: { Args: { _slug: string }; Returns: Json }
      cliente_optout: {
        Args: { _barbearia_id: string; _sair: boolean; _telefone: string }
        Returns: number
      }
      clientes_metricas: {
        Args: { _barbearia_id: string }
        Returns: {
          barbeiro_preferido: string
          barbeiros: string[]
          cancelamentos: number
          cliente_id: string
          dias_sem_vir: number
          faltas: number
          gasto: number
          intervalo_medio_dias: number
          primeira_visita: string
          proxima_visita: string
          servico_preferido: string
          status_recencia: string
          ticket_medio: number
          ultima_visita: string
          visitas: number
        }[]
      }
      clientes_resumo: {
        Args: { _barbearia_id: string; _fim: string; _inicio: string }
        Returns: Json
      }
      comissoes_relatorio: {
        Args: {
          _barbearia_id: string
          _barbeiro_id?: string
          _fim: string
          _inicio: string
        }
        Returns: Json
      }
      configurar_cartao_presente: {
        Args: { _ativo: boolean; _valores: number[] }
        Returns: undefined
      }
      configurar_fidelidade: { Args: { _ativa: boolean }; Returns: undefined }
      configurar_regra_fidelidade: {
        Args: { _mensagens: boolean; _meta: number; _recompensa: string }
        Returns: undefined
      }
      criar_agendamento: {
        Args: {
          _barbeiro_id: string
          _chave_ip: string
          _cliente: string
          _data_hora: string
          _produto_id: string
          _segredo: string
          _servico_id: string
          _slug: string
          _whatsapp: string
        }
        Returns: Json
      }
      definir_comissao_barbeiro: {
        Args: { _barbeiro_id: string; _percentual: number }
        Returns: Json
      }
      detalhes_agendamento: {
        Args: { _segredo: string; _token: string }
        Returns: Json
      }
      estatisticas_vitrine: { Args: { _slug: string }; Returns: Json }
      fidelidade_candidatos: {
        Args: { _limite?: number }
        Returns: {
          agendamento_id: string
          barbearia: string
          barbearia_id: string
          cliente_id: string
          faltam: number
          meta: number
          nome: string
          profissional: string
          recompensa: string
          saldo: number
          telefone: string
          tipo: string
        }[]
      }
      fidelidade_pontos: {
        Args: { _barbearia_id: string; _whatsapp: string }
        Returns: {
          ganhos: number
          resgatados: number
          saldo: number
        }[]
      }
      fidelidade_publica: { Args: { _slug: string }; Returns: Json }
      fidelidade_saldos: {
        Args: Record<PropertyKey, never>
        Returns: {
          cliente_id: string
          ganhos: number
          nome: string
          resgatados: number
          saldo: number
          whatsapp: string
        }[]
      }
      fin_relatorio: {
        Args: {
          _barbearia_id: string
          _barbeiro_id?: string
          _fim: string
          _inicio: string
        }
        Returns: Json
      }
      foto_cliente_contexto: {
        Args: { _segredo: string; _token: string }
        Returns: Json
      }
      foto_cliente_por_token: {
        Args: { _caminho: string; _segredo: string; _token: string }
        Returns: string
      }
      gerar_token_agendamento: {
        Args: { _id: string; _segredo: string }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      horarios_ocupados: {
        Args: { _barbearia_id: string; _data: string }
        Returns: string[]
      }
      ia_cancelar_agendamento: {
        Args: { _barbearia_id: string; _id: string; _telefone: string }
        Returns: Json
      }
      ia_chamar_humano: {
        Args: { _conversa_id: string; _motivo: string }
        Returns: Json
      }
      ia_criar_agendamento: {
        Args: {
          _barbearia_id: string
          _barbeiro_id: string
          _data_hora: string
          _nome: string
          _servico_id: string
          _telefone: string
        }
        Returns: Json
      }
      ia_definir_aniversario: {
        Args: {
          _barbearia_id: string
          _dia: number
          _mes: number
          _telefone: string
        }
        Returns: boolean
      }
      ia_fidelidade_saldo: {
        Args: { _barbearia_id: string; _telefone: string }
        Returns: Json
      }
      ia_iniciar_turno: {
        Args: {
          _barbearia_id: string
          _canal: string
          _telefone: string
          _texto: string
          _wa_id?: string
        }
        Returns: Json
      }
      ia_metricas: { Args: { _barbearia_id: string }; Returns: Json }
      ia_meus_agendamentos: {
        Args: { _barbearia_id: string; _telefone: string }
        Returns: Json
      }
      ia_painel_conversa: {
        Args: { _acao: string; _id: string }
        Returns: Json
      }
      ia_registrar_resposta: {
        Args: {
          _conversa_id: string
          _papel: string
          _texto: string
          _tokens: number
        }
        Returns: undefined
      }
      ia_remarcar_agendamento: {
        Args: {
          _barbearia_id: string
          _data_hora: string
          _id: string
          _telefone: string
        }
        Returns: Json
      }
      ia_salvar_config: {
        Args: {
          _ativo: boolean
          _barbearia_id: string
          _handoff: string
          _nome: string
          _regras: string
          _saudacao: string
          _tom: string
        }
        Returns: Json
      }
      lembretes_programados_candidatos: {
        Args: { _limite?: number }
        Returns: {
          barbearia: string
          barbearia_id: string
          barbeiro: string
          cliente_id: string
          id: string
          nome: string
          telefone: string
          texto: string
          vencimento: string
        }[]
      }
      lgpd_telefone: {
        Args: { _acao: string; _barbearia_id: string; _telefone: string }
        Returns: Json
      }
      limites_barbearia: {
        Args: { _id: string }
        Returns: {
          atendente_ia: boolean
          comissao_automatica: boolean
          dias_trial: number
          ia_conversas_mes: number
          max_barbeiros: number | null
          multi_unidades: boolean
          nome: string
          plano: string
          relatorios: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "planos_limites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      owns_barbearia: { Args: { _barbearia_id: string }; Returns: boolean }
      pagar_comissoes: {
        Args: {
          _barbearia_id: string
          _barbeiro_id: string
          _fim: string
          _inicio: string
        }
        Returns: Json
      }
      painel_atualizar_status: {
        Args: { _id: string; _status: string }
        Returns: Json
      }
      painel_cancelar_agendamento: { Args: { _id: string }; Returns: Json }
      painel_criar_agendamento: {
        Args: {
          _barbearia_id: string
          _barbeiro_id: string
          _cliente: string
          _data_hora: string
          _encaixe?: boolean
          _produto_id: string
          _servico_id: string
          _status?: string
          _whatsapp: string
        }
        Returns: Json
      }
      painel_fidelidade: {
        Args: Record<PropertyKey, never>
        Returns: {
          cliente_id: string
          nome: string
          pontos: number
          whatsapp: string
        }[]
      }
      painel_forma_pagamento: {
        Args: { _forma: string; _id: string }
        Returns: Json
      }
      painel_grade_dia: {
        Args: { _barbearia_id: string; _barbeiro_id?: string; _data: string }
        Returns: {
          barbeiro_id: string
          horario: string
          inicio: string
          livre: boolean
        }[]
      }
      painel_marcar_lidos: { Args: { _ids: string[] }; Returns: number }
      painel_remarcar_agendamento: {
        Args: { _data_hora: string; _encaixe?: boolean; _id: string }
        Returns: Json
      }
      pedido_publico: {
        Args: {
          _chave_ip: string
          _cliente: string
          _entrega: string
          _itens: Json
          _slug: string
          _whatsapp: string
        }
        Returns: Json
      }
      plano_vigente: { Args: { _id: string }; Returns: string }
      preco_efetivo_produto: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["produtos"]["Row"],
            Database["public"]["Tables"]["produtos"]["ComputedFields"]
          >
        }
        Returns: number
      }
      produtos_mais_vendidos: {
        Args: { _barbearia: string }
        Returns: string[]
      }
      produtos_relatorio: {
        Args: { _barbearia_id: string; _fim: string; _inicio: string }
        Returns: Json
      }
      recurso_liberado: {
        Args: { _id: string; _recurso: string }
        Returns: boolean
      }
      registrar_venda_produto: {
        Args: {
          _barbearia_id: string
          _barbeiro_id: string
          _cliente: string
          _forma: string
          _produto_id: string
          _quantidade: number
          _status: string
        }
        Returns: string
      }
      remarcar_agendamento: {
        Args: {
          _data_hora: string
          _id: string
          _segredo: string
          _telefone: string
          _token: string
        }
        Returns: Json
      }
      renovar_clube_venda: {
        Args: { _forma?: string; _venda: string }
        Returns: string
      }
      resgatar_fidelidade: {
        Args: { _cliente_id: string; _servico_id?: string }
        Returns: Json
      }
      situacao_assinatura: { Args: { _id: string }; Returns: Json }
      slug_disponivel: { Args: { _slug: string }; Returns: boolean }
      telefone_canonico: { Args: { _tel: string }; Returns: string }
      telefone_valido: { Args: { _tel: string }; Returns: boolean }
      wa_handoff: {
        Args: {
          _barbearia_id: string
          _motivo: string
          _telefone: string
          _texto_cliente: string
        }
        Returns: string
      }
      wa_limpar_retencao: { Args: Record<PropertyKey, never>; Returns: number }
      wa_resposta_lembrete: {
        Args: {
          _acao: string
          _barbearia_id: string
          _telefone: string
          _wa_contexto: string
        }
        Returns: Json
      }
      wa_salvar_preferencias: {
        Args: {
          _ativo: boolean
          _barbearia_id: string
          _horas: number[]
          _retencao: number
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "dono"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "dono"],
    },
  },
} as const
