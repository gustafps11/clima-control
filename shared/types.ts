export type PerfilUsuario = 'super_admin' | 'gestor' | 'tecnico';

export type TipoServicoHVAC =
  | 'Instalacao'
  | 'Limpeza'
  | 'Manutencao'
  | 'Recarga de Gas'
  | 'Reparo';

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
  data_agendamento: string; // YYYY-MM-DD
  hora_agendamento: string; // HH:mm:ss
  tipo_servico: TipoServicoHVAC;
  descricao: string | null;
  valor: number;
  feito: boolean;
  concluido_em: string | null;
  criado_em: string;
  clientes?: Cliente;
  tecnico?: Pick<Usuario, 'id' | 'nome'> | null;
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
