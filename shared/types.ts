export type PerfilUsuario = 'super_admin' | 'gestor' | 'tecnico';

export type TipoServicoHVAC =
  | 'Instalacao'
  | 'Limpeza'
  | 'Manutencao'
  | 'Recarga de Gas'
  | 'Reparo'
  | string;

export type PeriodicidadeContrato = 'mensal' | 'bimestral' | 'trimestral' | 'semestral' | 'anual';
export type PeriodicidadePreventivaServico =
  | 'nenhuma'
  | 'bimestral'
  | 'trimestral'
  | 'semestral'
  | 'anual';
export type StatusContrato = 'ativo' | 'vencido' | 'encerrado';
export type StatusManutencaoPreventiva = 'pendente' | 'realizada' | 'cancelada';
export type StatusEnvioWhatsApp = 'pendente' | 'enviado' | 'falhou';

export interface AbasTecnicoConfig {
  agenda: boolean;
  clientes: boolean;
  preventiva: boolean;
  contratos: boolean;
  financeiro: boolean;
}

export interface Empresa {
  id: string;
  nome: string;
  cnpj: string;
  email_contato: string | null;
  telefone: string | null;
  logo_url: string | null;
  ativo: boolean;
  criado_em: string;
  atualizado_em: string;
}

export interface ConfiguracaoAmbiente {
  id: string;
  empresa_id: string;
  modulo_financeiro_detalhado: boolean;
  modulo_agenda_avancada: boolean;
  campos_extras_aparelho: boolean;
  cor_primaria_custom: string;
  exibir_logo_topo: boolean;
  subtitulo_app: string;
  abas_tecnico?: AbasTecnicoConfig;
  precos_servicos_padrao?: Record<string, { ativo: boolean; valor_padrao: number }>;
  atualizado_em: string;
}

export interface Usuario {
  id: string;
  empresa_id: string | null;
  nome: string;
  email: string;
  perfil: PerfilUsuario;
  telefone: string | null;
  ativo: boolean;
  criado_em: string;
  empresas?: Empresa | null;
}

export interface AparelhoAC {
  marca: string;
  modelo?: string;
  btus: string;
  ambiente: string;
}

export interface Cliente {
  id: string;
  empresa_id: string;
  nome: string;
  telefone_whatsapp: string;
  observacoes: string | null;
  aparelhos_info: AparelhoAC[];
  cep: string | null;
  rua: string;
  numero: string;
  complemento_referencia: string | null;
  bairro: string;
  cidade: string;
  estado: string;
  latitude: number | null;
  longitude: number | null;
  link_maps: string | null;
  criado_em: string;
}

export interface Servico {
  id: string;
  empresa_id: string;
  cliente_id: string;
  tecnico_id: string | null;
  data_agendamento: string;
  hora_agendamento: string;
  tipo_servico: TipoServicoHVAC;
  periodicidade_preventiva?: PeriodicidadePreventivaServico;
  descricao: string | null;
  valor: number;
  feito: boolean;
  concluido_em: string | null;
  criado_em: string;
  clientes?: Cliente;
  tecnico?: Pick<Usuario, 'id' | 'nome'> | null;
}

export interface Contrato {
  id: string;
  empresa_id: string;
  cliente_id: string;
  periodicidade: PeriodicidadeContrato;
  data_inicio: string;
  data_renovacao: string;
  proxima_execucao: string;
  valor_recorrente: number;
  dias_antecedencia_alerta: number;
  status: StatusContrato;
  observacoes: string | null;
  criado_em: string;
  atualizado_em: string;
  clientes?: Cliente;
}

export interface ManutencaoPreventiva {
  id: string;
  empresa_id: string;
  contrato_id: string | null;
  servico_origem_id?: string | null;
  cliente_id: string;
  data_prevista: string;
  data_conclusao: string | null;
  intervalo_meses?: number;
  status: StatusManutencaoPreventiva;
  periodicidade?: PeriodicidadeContrato | null;
  observacoes: string | null;
  criado_em: string;
  clientes?: Cliente;
  contratos?: Pick<
    Contrato,
    'id' | 'periodicidade' | 'status' | 'valor_recorrente' | 'dias_antecedencia_alerta'
  > | null;
}

export interface LogWhatsAppPreventiva {
  id: string;
  empresa_id: string;
  manutencao_id: string;
  cliente_id: string;
  telefone_destino: string;
  ciclo_referencia: string;
  mensagem: string;
  status_envio: StatusEnvioWhatsApp;
  provider_message_id: string | null;
  erro_detalhe: string | null;
  enviado_em: string | null;
  criado_em: string;
}

export interface LogSincronizacao {
  id: string;
  empresa_id: string | null;
  evento: string;
  status_http: number;
  latencia_ms: number;
  criado_em: string;
  empresas?: Pick<Empresa, 'nome'> | null;
}