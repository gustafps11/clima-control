import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Users,
  DollarSign,
  MapPin,
  Navigation,
  CheckCircle2,
  Circle,
  Plus,
  Phone,
  LogOut,
  Wrench,
  Clock,
  Crosshair,
  TrendingUp,
  Search,
  Edit3,
  Trash2,
  FileText,
  ShieldAlert,
  Send,
  Bell,
  Sun,
  Moon,
  Eye,
  EyeOff,
  Tag,
  UserPlus,
  Check,
  X,
  MessageCircle,
} from 'lucide-react';
import { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { supabase, createEphemeralAuthClient } from '../../shared/supabaseClient';
import { ClimaControlLogo } from '../../shared/ClimaControlLogo';
import {
  Usuario,
  Empresa,
  ConfiguracaoAmbiente,
  Cliente,
  Servico,
  TipoServicoHVAC,
  Contrato,
  PeriodicidadeContrato,
  PeriodicidadePreventivaServico,
  StatusContrato,
  ManutencaoPreventiva,
  LogWhatsAppPreventiva,
  PerfilUsuario,
} from '../../shared/types';

type AbaMobile =
  | 'agenda'
  | 'clientes'
  | 'preventiva'
  | 'contratos'
  | 'financeiro'
  | 'valores'
  | 'equipe';

type FiltroPeriodo = 'hoje' | 'semana' | 'mes' | 'personalizado';
type FiltroStatusAgenda = 'todos' | 'pendentes' | 'feitos';

const PRECOS_PADRAO_INICIAIS: Record<string, { ativo: boolean; valor_padrao: number }> = {
  Limpeza: { ativo: true, valor_padrao: 250 },
  Instalacao: { ativo: true, valor_padrao: 650 },
  Manutencao: { ativo: true, valor_padrao: 200 },
  'Recarga de Gas': { ativo: true, valor_padrao: 220 },
  Reparo: { ativo: true, valor_padrao: 180 },
};

const MESES_POR_PERIODICIDADE: Record<PeriodicidadeContrato, number> = {
  mensal: 1,
  bimestral: 2,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

const LABEL_PERIODICIDADE: Record<string, string> = {
  nenhuma: 'Sem preventiva',
  mensal: 'Mensal (1 mês)',
  bimestral: 'Bimestral (2 meses)',
  trimestral: 'Trimestral (3 meses)',
  semestral: 'Semestral (6 meses)',
  anual: 'Anual (12 meses)',
};

function formatarMoeda(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarDataBR(dataISO: string): string {
  if (!dataISO) return '';
  const partes = dataISO.split('-');
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : dataISO;
}

function adicionarMesesISO(dataBaseISO: string, meses: number): string {
  const [anoStr, mesStr, diaStr] = dataBaseISO.split('-');
  const ano = Number(anoStr);
  const mes = Number(mesStr) - 1;
  const dia = Number(diaStr);
  const dt = new Date(Date.UTC(ano, mes + meses, 1, 12, 0, 0));
  const ultimoDiaMes = new Date(
    Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0, 12, 0, 0)
  ).getUTCDate();
  dt.setUTCDate(Math.min(dia, ultimoDiaMes));
  return dt.toISOString().split('T')[0];
}

function calcularProximaData(
  dataBaseISO: string,
  periodicidade: PeriodicidadeContrato
): string {
  const meses = MESES_POR_PERIODICIDADE[periodicidade] || 3;
  return adicionarMesesISO(dataBaseISO, meses);
}

function normalizarWhatsAppUrl(telefone: string, texto?: string): string {
  const digitos = (telefone || '').replace(/\D/g, '');
  const comDDI = digitos.startsWith('55') && digitos.length >= 12 ? digitos : `55${digitos}`;
  const msg = texto ? `?text=${encodeURIComponent(texto)}` : '';
  return `https://wa.me/${comDDI}${msg}`;
}

function gerarLinksNavegacao(cliente: Cliente) {
  const enderecoTexto = encodeURIComponent(
    `${cliente.rua}, ${cliente.numero} - ${cliente.bairro}, ${cliente.cidade} - ${cliente.estado}`
  );
  const queryCoord =
    cliente.latitude && cliente.longitude
      ? `${cliente.latitude},${cliente.longitude}`
      : enderecoTexto;

  return {
    googleMaps:
      cliente.link_maps || `https://www.google.com/maps/search/?api=1&query=${queryCoord}`,
    waze: `https://waze.com/ul?q=${queryCoord}&navigate=yes`,
  };
}

function FundoFlocosNeve({ corFloco = '#BAE6FD' }: { corFloco?: string }) {
  const flocos = [
    { x: '7%', y: '14%', size: 20, opacity: 0.28 },
    { x: '19%', y: '68%', size: 15, opacity: 0.22 },
    { x: '34%', y: '24%', size: 22, opacity: 0.2 },
    { x: '51%', y: '72%', size: 16, opacity: 0.25 },
    { x: '66%', y: '20%', size: 24, opacity: 0.22 },
    { x: '81%', y: '64%', size: 18, opacity: 0.26 },
    { x: '91%', y: '28%', size: 16, opacity: 0.24 },
  ];

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {flocos.map((f, idx) => (
        <svg
          key={idx}
          style={{
            left: f.x,
            top: f.y,
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            color: corFloco,
          }}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="absolute"
        >
          <line x1="12" y1="2" x2="12" y2="22" />
          <line x1="3.34" y1="7" x2="20.66" y2="17" />
          <line x1="20.66" y1="7" x2="3.34" y2="17" />
          <polyline points="9,5 12,8 15,5" />
          <polyline points="9,19 12,16 15,19" />
        </svg>
      ))}
    </div>
  );
}

export default function MobileFieldApp() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [config, setConfig] = useState<ConfiguracaoAmbiente | null>(null);

  // Login
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [manterConectado, setManterConectado] = useState(true);
  const [erroAuth, setErroAuth] = useState('');
  const [carregando, setCarregando] = useState(true);

  // Modo Escuro (persistido)
  const [modoEscuro, setModoEscuro] = useState<boolean>(() => {
    return localStorage.getItem('climacontrol_modo_escuro') === 'true';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', modoEscuro);
    localStorage.setItem('climacontrol_modo_escuro', String(modoEscuro));
  }, [modoEscuro]);

  // Navegação e Dados
  const [aba, setAba] = useState<AbaMobile>('agenda');
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [tecnicos, setTecnicos] = useState<Usuario[]>([]);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [preventivas, setPreventivas] = useState<ManutencaoPreventiva[]>([]);
  const [logsWhatsApp, setLogsWhatsApp] = useState<LogWhatsAppPreventiva[]>([]);

  // Filtros da Agenda
  const hojeISO = new Date().toISOString().split('T')[0];
  const [dataFiltroAgenda, setDataFiltroAgenda] = useState<string>(hojeISO);
  const [verTodosAgenda, setVerTodosAgenda] = useState<boolean>(false);
  const [filtroStatusAgenda, setFiltroStatusAgenda] = useState<FiltroStatusAgenda>('todos');
  const [buscaAgenda, setBuscaAgenda] = useState<string>('');
  const [mostrarBuscaAgenda, setMostrarBuscaAgenda] = useState<boolean>(false);

  // Filtros Clientes e Financeiro
  const [buscaCliente, setBuscaCliente] = useState<string>('');
  const [filtroPeriodo, setFiltroPeriodo] = useState<FiltroPeriodo>('mes');
  const [dataInicioCustom, setDataInicioCustom] = useState<string>(hojeISO);
  const [dataFimCustom, setDataFimCustom] = useState<string>(hojeISO);

  // Modal Cliente (Novo / Editar)
  const [modalCliente, setModalCliente] = useState(false);
  const [clienteEditandoId, setClienteEditandoId] = useState<string | null>(null);
  const [novoCliente, setNovoCliente] = useState({
    nome: '',
    telefone_whatsapp: '',
    observacoes: '',
    marca_aparelho: '',
    modelo_aparelho: '',
    btus_aparelho: '12.000 BTUs',
    ambiente_aparelho: 'Sala',
    cep: '',
    rua: '',
    numero: '',
    complemento_referencia: '',
    bairro: '',
    cidade: 'Goiânia',
    estado: 'GO',
    latitude: null as number | null,
    longitude: null as number | null,
  });

  // Modal Serviço (Novo / Editar)
  const [modalServico, setModalServico] = useState(false);
  const [servicoEditandoId, setServicoEditandoId] = useState<string | null>(null);
  const [novoServico, setNovoServico] = useState({
    cliente_id: '',
    tecnico_id: '',
    data_agendamento: hojeISO,
    hora_agendamento: '09:00',
    tipo_servico: 'Limpeza' as TipoServicoHVAC,
    periodicidade_preventiva: 'trimestral' as PeriodicidadePreventivaServico,
    descricao: '',
    valor: '250.00',
  });

  // Modal Contrato (Novo / Editar) e Confirmação de Exclusão
  const [modalContrato, setModalContrato] = useState(false);
  const [contratoEditandoId, setContratoEditandoId] = useState<string | null>(null);
  const [contratoExcluirAlvo, setContratoExcluirAlvo] = useState<Contrato | null>(null);
  const [novoContrato, setNovoContrato] = useState({
    cliente_id: '',
    periodicidade: 'trimestral' as PeriodicidadeContrato,
    data_inicio: hojeISO,
    data_renovacao: adicionarMesesISO(hojeISO, 12),
    valor_recorrente: '250.00',
    dias_antecedencia_alerta: '3',
    status: 'ativo' as StatusContrato,
    observacoes: '',
    criar_proxima_execucao: true,
    hora_primeira_execucao: '09:00',
  });

  // Preventiva: prazos editáveis por card e disparo WhatsApp
  const [prazosPreventivaMeses, setPrazosPreventivaMeses] = useState<Record<string, number>>({});
  const [datasPreventivaEdit, setDatasPreventivaEdit] = useState<Record<string, string>>({});
  const [disparandoWhatsAppId, setDisparandoWhatsAppId] = useState<string | null>(null);

  // Aba Valores (Gestor)
  const [precosEditaveis, setPrecosEditaveis] = useState<
    Record<string, { ativo: boolean; valor_padrao: number }>
  >(PRECOS_PADRAO_INICIAIS);
  const [novoTipoServicoNome, setNovoTipoServicoNome] = useState('');
  const [novoTipoServicoValor, setNovoTipoServicoValor] = useState('');
  const [salvandoPrecos, setSalvandoPrecos] = useState(false);

  // Aba Equipe (Gestor)
  const [modalFuncionario, setModalFuncionario] = useState(false);
  const [novoFuncionario, setNovoFuncionario] = useState({
    nome: '',
    email: '',
    senha: '',
    telefone: '',
    perfil: 'tecnico' as PerfilUsuario,
  });
  const [salvandoFuncionario, setSalvandoFuncionario] = useState(false);

  useEffect(() => {
    iniciarSessaoMobile();
  }, []);

  useEffect(() => {
    if (config?.precos_servicos_padrao) {
      setPrecosEditaveis({
        ...PRECOS_PADRAO_INICIAIS,
        ...config.precos_servicos_padrao,
      });
    }
  }, [config?.precos_servicos_padrao]);

  // Realtime HTTPS
  useEffect(() => {
    if (!empresa?.id) return;

    const channel = supabase
      .channel(`empresa-mobile-${empresa.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'servicos',
          filter: `empresa_id=eq.${empresa.id}`,
        },
        () => {
          carregarDadosOperacionais(empresa.id);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'manutencoes_preventivas',
          filter: `empresa_id=eq.${empresa.id}`,
        },
        () => {
          carregarDadosOperacionais(empresa.id);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'configuracoes_ambiente',
          filter: `empresa_id=eq.${empresa.id}`,
        },
        (payload: RealtimePostgresChangesPayload<ConfiguracaoAmbiente>) => {
          if (payload.new && 'id' in payload.new) {
            setConfig(payload.new as ConfiguracaoAmbiente);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [empresa?.id]);

  async function iniciarSessaoMobile() {
    setCarregando(true);
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      await carregarContextoEmpresa(data.session.user.id);
    }
    setCarregando(false);
  }

  async function carregarContextoEmpresa(userId: string) {
    const { data: usr } = await supabase
      .from('usuarios')
      .select('*, empresas(*)')
      .eq('id', userId)
      .single();

    if (!usr || !usr.empresa_id || !usr.ativo || !usr.empresas?.ativo) {
      await supabase.auth.signOut();
      setErroAuth('Usuário inativo ou empresa suspensa pelo administrador.');
      return;
    }

    const { data: cfg } = await supabase
      .from('configuracoes_ambiente')
      .select('*')
      .eq('empresa_id', usr.empresa_id)
      .single();

    setUsuario(usr);
    setEmpresa(usr.empresas);
    setConfig(cfg);
    setNovoServico((prev) => ({ ...prev, tecnico_id: usr.id }));
    await carregarDadosOperacionais(usr.empresa_id);
  }

  async function carregarDadosOperacionais(empresaId: string) {
    const [resCli, resSrv, resTec, resCon, resPrev, resLogs] = await Promise.all([
      supabase
        .from('clientes')
        .select('*')
        .eq('empresa_id', empresaId)
        .order('nome', { ascending: true }),
      supabase
        .from('servicos')
        .select('*, clientes(*), tecnico:usuarios!tecnico_id(id, nome)')
        .eq('empresa_id', empresaId)
        .order('data_agendamento', { ascending: true })
        .order('hora_agendamento', { ascending: true }),
      supabase
        .from('usuarios')
        .select('*')
        .eq('empresa_id', empresaId)
        .order('nome', { ascending: true }),
      supabase
        .from('contratos')
        .select('*, clientes(*)')
        .eq('empresa_id', empresaId)
        .order('proxima_execucao', { ascending: true }),
      supabase
        .from('manutencoes_preventivas')
        .select('*, clientes(*), contratos(id, periodicidade, status, valor_recorrente, dias_antecedencia_alerta)')
        .eq('empresa_id', empresaId)
        .order('data_prevista', { ascending: true }),
      supabase
        .from('logs_whatsapp_preventiva')
        .select('*')
        .eq('empresa_id', empresaId)
        .order('criado_em', { ascending: false })
        .limit(100),
    ]);

    if (resCli.data) setClientes(resCli.data);
    if (resSrv.data) setServicos(resSrv.data);
    if (resTec.data) setTecnicos(resTec.data);
    if (resCon.data) setContratos(resCon.data);
    if (resPrev.data) setPreventivas(resPrev.data);
    if (resLogs.data) setLogsWhatsApp(resLogs.data);
  }

  async function handleLoginMobile(e: React.FormEvent) {
    e.preventDefault();
    setErroAuth('');
    setCarregando(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: senha,
    });

    if (error || !data.user) {
      setErroAuth('E-mail ou senha incorretos.');
      setCarregando(false);
      return;
    }

    await carregarContextoEmpresa(data.user.id);
    setCarregando(false);
  }

  // Abas visíveis conforme perfil (Técnico vê apenas Agenda e Clientes por padrão, ou o que Super Admin liberar)
  const abasDisponiveis = useMemo(() => {
    const isGestor = usuario?.perfil === 'gestor';
    const permTec = config?.abas_tecnico || {
      agenda: true,
      clientes: true,
      preventiva: false,
      contratos: false,
      financeiro: false,
    };

    const lista: Array<{ id: AbaMobile; label: string; icon: React.ReactNode; badge?: number }> = [];

    if (isGestor || permTec.agenda !== false) {
      lista.push({ id: 'agenda', label: 'Agenda', icon: <Calendar className="w-5 h-5" /> });
    }
    if (isGestor || permTec.clientes !== false) {
      lista.push({ id: 'clientes', label: 'Clientes', icon: <Users className="w-5 h-5" /> });
    }

    const pendentesUrgentes = preventivas.filter(
      (p) => p.status === 'pendente' && p.data_prevista <= hojeISO
    ).length;

    if (isGestor || permTec.preventiva) {
      lista.push({
        id: 'preventiva',
        label: 'Preventiva',
        icon: <Bell className="w-5 h-5" />,
        badge: pendentesUrgentes > 0 ? pendentesUrgentes : undefined,
      });
    }
    if (isGestor || permTec.contratos) {
      lista.push({
        id: 'contratos',
        label: 'Contratos',
        icon: <FileText className="w-5 h-5" />,
      });
    }
    if ((isGestor || permTec.financeiro) && config?.modulo_financeiro_detalhado !== false) {
      lista.push({
        id: 'financeiro',
        label: 'Financeiro',
        icon: <DollarSign className="w-5 h-5" />,
      });
    }
    if (isGestor) {
      lista.push({ id: 'valores', label: 'Valores', icon: <Tag className="w-5 h-5" /> });
      lista.push({ id: 'equipe', label: 'Equipe', icon: <UserPlus className="w-5 h-5" /> });
    }

    return lista;
  }, [usuario?.perfil, config, preventivas, hojeISO]);

  // Gerar registro na aba Preventiva SOMENTE quando o serviço for concluído
  async function gerarPreventivaAoConcluirServico(servico: Servico) {
    if (!empresa) return;
    const freq = servico.periodicidade_preventiva;
    const isLimpezaOuManutencao =
      servico.tipo_servico === 'Limpeza' || servico.tipo_servico === 'Manutencao';

    const periodicidadeEfetiva: PeriodicidadeContrato | null =
      freq && freq !== 'nenhuma'
        ? (freq as PeriodicidadeContrato)
        : isLimpezaOuManutencao
        ? 'trimestral'
        : null;

    if (!periodicidadeEfetiva) return;

    // Evita duplicar preventiva para o mesmo serviço
    const { data: jaExiste } = await supabase
      .from('manutencoes_preventivas')
      .select('id')
      .eq('servico_origem_id', servico.id)
      .maybeSingle();

    if (jaExiste) return;

    const meses = MESES_POR_PERIODICIDADE[periodicidadeEfetiva] || 3;
    const dataBase = servico.data_agendamento || hojeISO;
    const dataPrevista = adicionarMesesISO(dataBase, meses);

    await supabase.from('manutencoes_preventivas').insert({
      empresa_id: empresa.id,
      contrato_id: null,
      servico_origem_id: servico.id,
      cliente_id: servico.cliente_id,
      data_prevista: dataPrevista,
      intervalo_meses: meses,
      periodicidade: periodicidadeEfetiva,
      status: 'pendente',
      observacoes: `Gerada após conclusão de ${servico.tipo_servico} (${LABEL_PERIODICIDADE[periodicidadeEfetiva]})`,
    });
  }

  async function alternarFeitoServico(servico: Servico) {
    const novoStatus = !servico.feito;
    const concluidoEm = novoStatus ? new Date().toISOString() : null;

    setServicos((prev) =>
      prev.map((s) =>
        s.id === servico.id ? { ...s, feito: novoStatus, concluido_em: concluidoEm } : s
      )
    );

    const { error } = await supabase
      .from('servicos')
      .update({ feito: novoStatus, concluido_em: concluidoEm })
      .eq('id', servico.id);

    if (error) {
      if (empresa) await carregarDadosOperacionais(empresa.id);
      return;
    }

    if (novoStatus) {
      await gerarPreventivaAoConcluirServico(servico);
    }

    if (empresa) {
      await carregarDadosOperacionais(empresa.id);
    }
  }

  function abrirModalNovoServico() {
    const tiposAtivos = Object.entries(precosEditaveis).filter(([, cfg]) => cfg.ativo);
    const tipoInicial = tiposAtivos[0]?.[0] || 'Limpeza';
    const valorInicial = tiposAtivos[0]?.[1]?.valor_padrao ?? 250;

    setServicoEditandoId(null);
    setNovoServico({
      cliente_id: '',
      tecnico_id: usuario?.id || '',
      data_agendamento: dataFiltroAgenda || hojeISO,
      hora_agendamento: '09:00',
      tipo_servico: tipoInicial,
      periodicidade_preventiva: 'trimestral',
      descricao: '',
      valor: valorInicial.toFixed(2),
    });
    setModalServico(true);
  }

  function abrirModalEditarServico(srv: Servico) {
    setServicoEditandoId(srv.id);
    setNovoServico({
      cliente_id: srv.cliente_id,
      tecnico_id: srv.tecnico_id || usuario?.id || '',
      data_agendamento: srv.data_agendamento,
      hora_agendamento: srv.hora_agendamento.slice(0, 5),
      tipo_servico: srv.tipo_servico,
      periodicidade_preventiva: srv.periodicidade_preventiva || 'nenhuma',
      descricao: srv.descricao || '',
      valor: Number(srv.valor).toFixed(2),
    });
    setModalServico(true);
  }

  async function salvarServico(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa || !novoServico.cliente_id) return;

    const payload = {
      empresa_id: empresa.id,
      cliente_id: novoServico.cliente_id,
      tecnico_id: novoServico.tecnico_id || usuario?.id || null,
      data_agendamento: novoServico.data_agendamento,
      hora_agendamento: novoServico.hora_agendamento,
      tipo_servico: novoServico.tipo_servico,
      periodicidade_preventiva: novoServico.periodicidade_preventiva,
      descricao: novoServico.descricao || null,
      valor: parseFloat(novoServico.valor) || 0,
    };

    if (servicoEditandoId) {
      const { error } = await supabase
        .from('servicos')
        .update(payload)
        .eq('id', servicoEditandoId);
      if (error) {
        alert(`Erro ao atualizar serviço: ${error.message}`);
        return;
      }
    } else {
      const { error } = await supabase.from('servicos').insert({
        ...payload,
        feito: false,
      });
      if (error) {
        alert(`Erro ao agendar serviço: ${error.message}`);
        return;
      }
    }

    setModalServico(false);
    setServicoEditandoId(null);
    await carregarDadosOperacionais(empresa.id);
  }

  // Clientes: Criar / Editar / CEP / GPS
  function capturarGpsAtual() {
    if (!navigator.geolocation) {
      alert('Geolocalização não suportada neste aparelho.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNovoCliente((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }));
      },
      () => alert('Permita o acesso à localização no navegador/celular.')
    );
  }

  async function buscarCepHTTPS(cep: string) {
    const limpo = cep.replace(/\D/g, '');
    if (limpo.length !== 8) return;
    try {
      const resp = await fetch(`https://viacep.com.br/ws/${limpo}/json/`);
      const dados = await resp.json();
      if (!dados.erro) {
        setNovoCliente((prev) => ({
          ...prev,
          rua: dados.logradouro || prev.rua,
          bairro: dados.bairro || prev.bairro,
          cidade: dados.localidade || prev.cidade,
          estado: dados.uf || prev.estado,
        }));
      }
    } catch {
      // Silencioso caso offline
    }
  }

  function abrirModalNovoCliente() {
    setClienteEditandoId(null);
    setNovoCliente({
      nome: '',
      telefone_whatsapp: '',
      observacoes: '',
      marca_aparelho: '',
      modelo_aparelho: '',
      btus_aparelho: '12.000 BTUs',
      ambiente_aparelho: 'Sala',
      cep: '',
      rua: '',
      numero: '',
      complemento_referencia: '',
      bairro: '',
      cidade: 'Goiânia',
      estado: 'GO',
      latitude: null,
      longitude: null,
    });
    setModalCliente(true);
  }

  function abrirModalEditarCliente(cli: Cliente) {
    const ap = cli.aparelhos_info?.[0];
    setClienteEditandoId(cli.id);
    setNovoCliente({
      nome: cli.nome,
      telefone_whatsapp: cli.telefone_whatsapp,
      observacoes: cli.observacoes || '',
      marca_aparelho: ap?.marca || '',
      modelo_aparelho: ap?.modelo || '',
      btus_aparelho: ap?.btus || '12.000 BTUs',
      ambiente_aparelho: ap?.ambiente || 'Sala',
      cep: cli.cep || '',
      rua: cli.rua,
      numero: cli.numero,
      complemento_referencia: cli.complemento_referencia || '',
      bairro: cli.bairro,
      cidade: cli.cidade,
      estado: cli.estado,
      latitude: cli.latitude,
      longitude: cli.longitude,
    });
    setModalCliente(true);
  }

  async function salvarCliente(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa) return;

    const aparelhos = novoCliente.marca_aparelho
      ? [
          {
            marca: novoCliente.marca_aparelho,
            modelo: novoCliente.modelo_aparelho || undefined,
            btus: novoCliente.btus_aparelho,
            ambiente: novoCliente.ambiente_aparelho,
          },
        ]
      : [];

    const linkMaps =
      novoCliente.latitude && novoCliente.longitude
        ? `https://www.google.com/maps/search/?api=1&query=${novoCliente.latitude},${novoCliente.longitude}`
        : null;

    const payload = {
      empresa_id: empresa.id,
      nome: novoCliente.nome,
      telefone_whatsapp: novoCliente.telefone_whatsapp,
      observacoes: novoCliente.observacoes || null,
      aparelhos_info: aparelhos,
      cep: novoCliente.cep || null,
      rua: novoCliente.rua,
      numero: novoCliente.numero,
      complemento_referencia: novoCliente.complemento_referencia || null,
      bairro: novoCliente.bairro,
      cidade: novoCliente.cidade,
      estado: novoCliente.estado,
      latitude: novoCliente.latitude,
      longitude: novoCliente.longitude,
      link_maps: linkMaps,
    };

    if (clienteEditandoId) {
      const { error } = await supabase
        .from('clientes')
        .update(payload)
        .eq('id', clienteEditandoId);
      if (error) {
        alert(`Erro ao atualizar cliente: ${error.message}`);
        return;
      }
    } else {
      const { error } = await supabase.from('clientes').insert(payload);
      if (error) {
        alert(`Erro ao cadastrar cliente: ${error.message}`);
        return;
      }
    }

    setModalCliente(false);
    setClienteEditandoId(null);
    await carregarDadosOperacionais(empresa.id);
  }

  // Contratos: Criar / Editar / Excluir
  function abrirModalNovoContrato() {
    setContratoEditandoId(null);
    setNovoContrato({
      cliente_id: '',
      periodicidade: 'trimestral',
      data_inicio: hojeISO,
      data_renovacao: adicionarMesesISO(hojeISO, 12),
      valor_recorrente: '250.00',
      dias_antecedencia_alerta: '3',
      status: 'ativo',
      observacoes: '',
      criar_proxima_execucao: true,
      hora_primeira_execucao: '09:00',
    });
    setModalContrato(true);
  }

  function abrirModalEditarContrato(con: Contrato) {
    setContratoEditandoId(con.id);
    setNovoContrato({
      cliente_id: con.cliente_id,
      periodicidade: con.periodicidade,
      data_inicio: con.data_inicio,
      data_renovacao: con.data_renovacao,
      valor_recorrente: Number(con.valor_recorrente).toFixed(2),
      dias_antecedencia_alerta: String(con.dias_antecedencia_alerta ?? 3),
      status: con.status,
      observacoes: con.observacoes || '',
      criar_proxima_execucao: false,
      hora_primeira_execucao: '09:00',
    });
    setModalContrato(true);
  }

  async function salvarContrato(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa || !novoContrato.cliente_id) return;

    const proximaExecucao = calcularProximaData(
      novoContrato.data_inicio,
      novoContrato.periodicidade
    );
    const meses = MESES_POR_PERIODICIDADE[novoContrato.periodicidade] || 3;

    const payload = {
      empresa_id: empresa.id,
      cliente_id: novoContrato.cliente_id,
      periodicidade: novoContrato.periodicidade,
      data_inicio: novoContrato.data_inicio,
      data_renovacao: novoContrato.data_renovacao,
      proxima_execucao: proximaExecucao,
      valor_recorrente: parseFloat(novoContrato.valor_recorrente) || 0,
      dias_antecedencia_alerta: parseInt(novoContrato.dias_antecedencia_alerta, 10) || 3,
      status: novoContrato.status,
      observacoes: novoContrato.observacoes || null,
    };

    if (contratoEditandoId) {
      const { error } = await supabase
        .from('contratos')
        .update(payload)
        .eq('id', contratoEditandoId);

      if (error) {
        alert(`Erro ao editar contrato: ${error.message}`);
        return;
      }

      // Atualiza preventiva pendente vinculada ao contrato, se existir
      await supabase
        .from('manutencoes_preventivas')
        .update({
          data_prevista: proximaExecucao,
          intervalo_meses: meses,
          periodicidade: novoContrato.periodicidade,
        })
        .eq('contrato_id', contratoEditandoId)
        .eq('status', 'pendente');
    } else {
      const { data: contratoCriado, error } = await supabase
        .from('contratos')
        .insert(payload)
        .select('id')
        .single();

      if (error || !contratoCriado) {
        alert(`Erro ao criar contrato: ${error?.message || 'Erro desconhecido'}`);
        return;
      }

      // Cria o ciclo na aba Preventiva
      await supabase.from('manutencoes_preventivas').insert({
        empresa_id: empresa.id,
        contrato_id: contratoCriado.id,
        cliente_id: novoContrato.cliente_id,
        data_prevista: proximaExecucao,
        intervalo_meses: meses,
        periodicidade: novoContrato.periodicidade,
        status: 'pendente',
        observacoes: `Contrato ${LABEL_PERIODICIDADE[novoContrato.periodicidade]}`,
      });

      // Opcional: lançar a próxima execução automaticamente na Agenda
      if (novoContrato.criar_proxima_execucao) {
        await supabase.from('servicos').insert({
          empresa_id: empresa.id,
          cliente_id: novoContrato.cliente_id,
          tecnico_id: usuario?.id || null,
          data_agendamento: proximaExecucao,
          hora_agendamento: novoContrato.hora_primeira_execucao || '09:00',
          tipo_servico: 'Manutencao',
          periodicidade_preventiva:
            novoContrato.periodicidade === 'mensal'
              ? 'bimestral'
              : (novoContrato.periodicidade as PeriodicidadePreventivaServico),
          descricao: `Manutenção Preventiva de Contrato (${LABEL_PERIODICIDADE[novoContrato.periodicidade]})`,
          valor: parseFloat(novoContrato.valor_recorrente) || 0,
          feito: false,
        });
      }
    }

    setModalContrato(false);
    setContratoEditandoId(null);
    await carregarDadosOperacionais(empresa.id);
  }

  async function confirmarExcluirContrato() {
    if (!empresa || !contratoExcluirAlvo) return;
    const { error } = await supabase
      .from('contratos')
      .delete()
      .eq('id', contratoExcluirAlvo.id);

    if (error) {
      alert(`Erro ao excluir contrato: ${error.message}`);
      return;
    }

    setContratoExcluirAlvo(null);
    await carregarDadosOperacionais(empresa.id);
  }

  // Preventiva: concluir e agendar próximo ciclo + disparo WhatsApp
  async function concluirPreventivaEAgendarProxima(item: ManutencaoPreventiva) {
    if (!empresa) return;

    const meses =
      prazosPreventivaMeses[item.id] ??
      item.intervalo_meses ??
      (item.contratos?.periodicidade
        ? MESES_POR_PERIODICIDADE[item.contratos.periodicidade]
        : 3);

    const proximaData = adicionarMesesISO(hojeISO, meses);

    const { error } = await supabase
      .from('manutencoes_preventivas')
      .update({
        status: 'realizada',
        data_conclusao: hojeISO,
      })
      .eq('id', item.id);

    if (error) {
      alert(`Erro ao concluir preventiva: ${error.message}`);
      return;
    }

    if (item.contrato_id) {
      await supabase
        .from('contratos')
        .update({ proxima_execucao: proximaData })
        .eq('id', item.contrato_id);
    }

    await supabase.from('manutencoes_preventivas').insert({
      empresa_id: empresa.id,
      contrato_id: item.contrato_id || null,
      cliente_id: item.cliente_id,
      data_prevista: proximaData,
      intervalo_meses: meses,
      periodicidade: item.periodicidade || item.contratos?.periodicidade || null,
      status: 'pendente',
      observacoes: `Próximo ciclo preventivo (+${meses} ${meses === 1 ? 'mês' : 'meses'})`,
    });

    await carregarDadosOperacionais(empresa.id);
  }

  async function atualizarPrazoOuDataPreventiva(
    item: ManutencaoPreventiva,
    novoMeses: number,
    novaData?: string
  ) {
    if (!empresa) return;
    const dataAtualizada = novaData || adicionarMesesISO(hojeISO, novoMeses);

    setPrazosPreventivaMeses((prev) => ({ ...prev, [item.id]: novoMeses }));
    setDatasPreventivaEdit((prev) => ({ ...prev, [item.id]: dataAtualizada }));

    await supabase
      .from('manutencoes_preventivas')
      .update({
        intervalo_meses: novoMeses,
        data_prevista: dataAtualizada,
      })
      .eq('id', item.id);

    await carregarDadosOperacionais(empresa.id);
  }

  async function dispararWhatsAppPreventivaAgora(item: ManutencaoPreventiva) {
    if (!empresa) return;
    setDisparandoWhatsAppId(item.id);
    try {
      const { error } = await supabase.functions.invoke('disparar-preventivas-whatsapp', {
        body: { manutencao_id: item.id },
      });
      if (error) {
        alert(`Aviso no disparo automático: ${error.message}`);
      }
      await carregarDadosOperacionais(empresa.id);
    } finally {
      setDisparandoWhatsAppId(null);
    }
  }

  // Aba Valores (Gestor)
  async function salvarTabelaPrecos() {
    if (!empresa || !config) return;
    setSalvandoPrecos(true);
    const { error } = await supabase
      .from('configuracoes_ambiente')
      .update({ precos_servicos_padrao: precosEditaveis })
      .eq('id', config.id);

    setSalvandoPrecos(false);
    if (error) {
      alert(`Erro ao salvar valores: ${error.message}`);
      return;
    }
    setConfig({ ...config, precos_servicos_padrao: precosEditaveis });
    alert('Tabela de valores atualizada com sucesso!');
  }

  function adicionarNovoTipoServicoPreco(e: React.FormEvent) {
    e.preventDefault();
    const nomeLimpo = novoTipoServicoNome.trim();
    if (!nomeLimpo) return;
    const valorNum = parseFloat(novoTipoServicoValor) || 0;

    setPrecosEditaveis((prev) => ({
      ...prev,
      [nomeLimpo]: { ativo: true, valor_padrao: valorNum },
    }));
    setNovoTipoServicoNome('');
    setNovoTipoServicoValor('');
  }

  // Aba Equipe (Gestor)
  async function cadastrarNovoFuncionario(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa) return;
    setSalvandoFuncionario(true);

    try {
      const authTemp = createEphemeralAuthClient();
      const { data: authData, error: authErr } = await authTemp.auth.signUp({
        email: novoFuncionario.email.trim(),
        password: novoFuncionario.senha,
      });

      if (authErr || !authData.user) {
        alert(`Erro ao criar acesso: ${authErr?.message || 'Verifique os dados.'}`);
        return;
      }

      const { error: dbErr } = await supabase.from('usuarios').insert({
        id: authData.user.id,
        empresa_id: empresa.id,
        nome: novoFuncionario.nome.trim(),
        email: novoFuncionario.email.trim(),
        telefone: novoFuncionario.telefone.trim() || null,
        perfil: novoFuncionario.perfil,
        ativo: true,
      });

      if (dbErr) {
        alert(`Erro ao salvar perfil do funcionário: ${dbErr.message}`);
        return;
      }

      setModalFuncionario(false);
      setNovoFuncionario({
        nome: '',
        email: '',
        senha: '',
        telefone: '',
        perfil: 'tecnico',
      });
      await carregarDadosOperacionais(empresa.id);
    } finally {
      setSalvandoFuncionario(false);
    }
  }

  async function removerFuncionario(func: Usuario) {
    if (!empresa) return;
    if (func.id === usuario?.id) {
      alert('Você não pode excluir o próprio usuário logado.');
      return;
    }
    if (!window.confirm(`Deseja realmente remover ${func.nome} da equipe?`)) return;

    const { error } = await supabase.from('usuarios').delete().eq('id', func.id);
    if (error) {
      alert(`Não foi possível excluir: ${error.message}`);
      return;
    }
    await carregarDadosOperacionais(empresa.id);
  }

  // Listas filtradas
  const servicosFiltradosAgenda = useMemo(() => {
    const termo = buscaAgenda.trim().toLowerCase();
    return servicos.filter((srv) => {
      const matchData =
        verTodosAgenda || termo.length > 0 ? true : srv.data_agendamento === dataFiltroAgenda;
      const matchStatus =
        filtroStatusAgenda === 'todos'
          ? true
          : filtroStatusAgenda === 'feitos'
          ? srv.feito
          : !srv.feito;
      const matchBusca =
        !termo ||
        srv.clientes?.nome?.toLowerCase().includes(termo) ||
        srv.tipo_servico?.toLowerCase().includes(termo) ||
        (srv.descricao || '').toLowerCase().includes(termo);

      return matchData && matchStatus && matchBusca;
    });
  }, [servicos, dataFiltroAgenda, verTodosAgenda, filtroStatusAgenda, buscaAgenda]);

  const clientesFiltrados = useMemo(() => {
    const termo = buscaCliente.trim().toLowerCase();
    if (!termo) return clientes;
    return clientes.filter(
      (c) =>
        c.nome.toLowerCase().includes(termo) ||
        c.bairro.toLowerCase().includes(termo) ||
        c.telefone_whatsapp.includes(termo)
    );
  }, [clientes, buscaCliente]);

  const preventivasPendentesAgrupadas = useMemo(() => {
    const pendentes = preventivas.filter((p) => p.status === 'pendente');
    return {
      atrasadas: pendentes.filter((p) => p.data_prevista < hojeISO),
      hoje: pendentes.filter((p) => p.data_prevista === hojeISO),
      proximas: pendentes.filter((p) => p.data_prevista > hojeISO),
    };
  }, [preventivas, hojeISO]);

  const resumoFinanceiro = useMemo(() => {
    const hoje = new Date();
    const filtrados = servicos.filter((s) => {
      if (filtroPeriodo === 'hoje') return s.data_agendamento === hojeISO;
      if (filtroPeriodo === 'semana') {
        const dt = new Date(`${s.data_agendamento}T12:00:00`);
        const diffDias = (dt.getTime() - hoje.getTime()) / (1000 * 3600 * 24);
        return diffDias >= -7 && diffDias <= 7;
      }
      if (filtroPeriodo === 'mes') {
        return s.data_agendamento.slice(0, 7) === hojeISO.slice(0, 7);
      }
      return s.data_agendamento >= dataInicioCustom && s.data_agendamento <= dataFimCustom;
    });

    const realizados = filtrados.filter((s) => s.feito);
    const pendentes = filtrados.filter((s) => !s.feito);

    const rendaRealizada = realizados.reduce((acc, s) => acc + Number(s.valor), 0);
    const valorPendente = pendentes.reduce((acc, s) => acc + Number(s.valor), 0);

    return {
      rendaRealizada,
      valorPendente,
      previsaoTotal: rendaRealizada + valorPendente,
      qtdFeitos: realizados.length,
      qtdPendentes: pendentes.length,
    };
  }, [servicos, filtroPeriodo, hojeISO, dataInicioCustom, dataFimCustom]);

  // Tela de carregamento
  if (carregando) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-3">
          <ClimaControlLogo size={54} subtitle="Operação & Manutenção" />
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Carregando ambiente...
          </p>
        </div>
      </div>
    );
  }

  // Tela de Login
  if (!usuario || !empresa) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex flex-col">
        <div className="relative bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#0284C7] text-white px-6 pt-10 pb-14 rounded-b-[2.5rem] shadow-lg overflow-hidden">
          <FundoFlocosNeve corFloco="#BAE6FD" />
          <div className="relative z-10 max-w-md mx-auto">
            <ClimaControlLogo size={46} inverted subtitle="Operação & Manutenção" />
            <h1 className="mt-6 text-2xl font-extrabold tracking-tight">
              Acesso ao Sistema
            </h1>
            <p className="mt-1 text-xs text-blue-100">
              Agenda técnica, clientes e manutenção preventiva em tempo real.
            </p>
          </div>
        </div>

        <main className="flex-1 px-5 py-6 max-w-md w-full mx-auto">
          <form
            onSubmit={handleLoginMobile}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-md border border-slate-200 dark:border-slate-800 space-y-4"
          >
            {erroAuth && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300">
                {erroAuth}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                E-mail
              </label>
              <input
                type="email"
                required
                placeholder="seu@email.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                Senha
              </label>
              <div className="relative">
                <input
                  type={mostrarSenha ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((prev) => !prev)}
                  aria-label={mostrarSenha ? 'Ocultar senha' : 'Ver senha'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {mostrarSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={manterConectado}
                  onChange={(e) => setManterConectado(e.target.checked)}
                  className="rounded border-slate-300 text-[#1D4ED8]"
                />
                Manter conectado
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-sm font-extrabold shadow-sm transition cursor-pointer"
            >
              Entrar
            </button>
          </form>
        </main>
      </div>
    );
  }

  const corPrimaria = config?.cor_primaria_custom || '#1D4ED8';
  const clienteSelecionadoNovoServico = clientes.find(
    (c) => c.id === novoServico.cliente_id
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24 max-w-md mx-auto">
      {/* Cabeçalho Compacto com Logo da Empresa, Modo Escuro e Sair */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {empresa.logo_url ? (
            <img
              src={empresa.logo_url}
              alt={empresa.nome}
              className="w-9 h-9 rounded-xl object-contain bg-slate-50 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <ClimaControlLogo showText={false} size={36} />
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              {empresa.nome}
            </h1>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {usuario.nome} • {usuario.perfil === 'gestor' ? 'Gestor' : 'Técnico'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setModoEscuro((prev) => !prev)}
            aria-label={modoEscuro ? 'Ativar modo claro' : 'Ativar modo escuro'}
            title={modoEscuro ? 'Modo Claro' : 'Modo Escuro'}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
          >
            {modoEscuro ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={async () => {
              await supabase.auth.signOut();
              setUsuario(null);
              setEmpresa(null);
            }}
            aria-label="Sair"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      </header>

      <main className="p-3.5 space-y-3.5">
        {/* ================= ABA AGENDA ================= */}
        {aba === 'agenda' && (
          <>
            <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col min-w-0">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Data da Agenda
                  </label>
                  <input
                    type="date"
                    value={dataFiltroAgenda}
                    onChange={(e) => {
                      setDataFiltroAgenda(e.target.value);
                      setVerTodosAgenda(false);
                    }}
                    className="input-data-compacta rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-slate-800 dark:text-slate-100 outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 self-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setMostrarBuscaAgenda((prev) => !prev)}
                    aria-label="Buscar serviço"
                    className={`h-[34px] w-[34px] inline-flex items-center justify-center rounded-xl border transition cursor-pointer ${
                      mostrarBuscaAgenda || buscaAgenda
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-600 dark:border-sky-600'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setVerTodosAgenda((prev) => !prev)}
                    className={`h-[34px] px-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      verTodosAgenda
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-600 dark:border-sky-600'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    Ver Todos
                  </button>

                  <button
                    type="button"
                    onClick={abrirModalNovoServico}
                    style={{ backgroundColor: corPrimaria }}
                    className="h-[34px] inline-flex items-center gap-1 px-3 rounded-xl text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Serviço
                  </button>
                </div>
              </div>

              {(mostrarBuscaAgenda || buscaAgenda) && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar cliente, serviço ou observação..."
                    value={buscaAgenda}
                    onChange={(e) => setBuscaAgenda(e.target.value)}
                    className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 outline-none"
                  />
                  {buscaAgenda && (
                    <button
                      type="button"
                      onClick={() => setBuscaAgenda('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {config?.modulo_agenda_avancada !== false && (
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {(['todos', 'pendentes', 'feitos'] as FiltroStatusAgenda[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFiltroStatusAgenda(st)}
                      className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                        filtroStatusAgenda === st
                          ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-900 dark:text-sky-200'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {st === 'todos' ? 'Todos' : st === 'pendentes' ? 'Não Feitos' : 'Feitos'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {servicosFiltradosAgenda.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-slate-500 dark:text-slate-400 text-xs">
                Nenhum serviço encontrado para esta data/filtro.
              </div>
            ) : (
              <div className="space-y-3">
                {servicosFiltradosAgenda.map((srv) => {
                  const nav = srv.clientes ? gerarLinksNavegacao(srv.clientes) : null;
                  const freqPrev = srv.periodicidade_preventiva;
                  return (
                    <div
                      key={srv.id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl p-4 border transition shadow-xs ${
                        srv.feito
                          ? 'border-emerald-200 dark:border-emerald-800/70'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#0284C7] dark:text-sky-400">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {formatarDataBR(srv.data_agendamento)} •{' '}
                              {srv.hora_agendamento.slice(0, 5)}
                            </span>
                            <span>• {srv.tipo_servico}</span>
                          </div>

                          {freqPrev && freqPrev !== 'nenhuma' && (
                            <span className="mt-1.5 inline-block px-2.5 py-0.5 rounded-md bg-amber-100/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold">
                              Preventiva {freqPrev}
                            </span>
                          )}

                          <h3 className="mt-1.5 font-extrabold text-slate-900 dark:text-white text-base">
                            {srv.clientes?.nome}
                          </h3>

                          {srv.clientes && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {srv.clientes.rua}, {srv.clientes.numero} — {srv.clientes.bairro}
                            </p>
                          )}

                          {srv.descricao && (
                            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                              {srv.descricao}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => abrirModalEditarServico(srv)}
                            aria-label="Editar serviço"
                            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => alternarFeitoServico(srv)}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                              srv.feito
                                ? 'bg-emerald-600 text-white'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700'
                            }`}
                          >
                            {srv.feito ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Feito
                              </>
                            ) : (
                              <>
                                <Circle className="w-3.5 h-3.5" />
                                Pendente
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          Técnico: <strong>{srv.tecnico?.nome || 'Equipe'}</strong> •{' '}
                          <strong>{formatarMoeda(Number(srv.valor))}</strong>
                        </span>

                        {nav && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {srv.clientes?.telefone_whatsapp && (
                              <a
                                href={normalizarWhatsAppUrl(srv.clientes.telefone_whatsapp)}
                                target="_blank"
                                rel="noreferrer"
                                aria-label="WhatsApp"
                                className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <a
                              href={nav.googleMaps}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800 text-[11px] font-bold"
                            >
                              <MapPin className="w-3 h-3" />
                              Maps
                            </a>
                            <a
                              href={nav.waze}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800 text-[11px] font-bold"
                            >
                              <Navigation className="w-3 h-3" />
                              Waze
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ================= ABA CLIENTES ================= */}
        {aba === 'clientes' && (
          <>
            <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Clientes ({clientes.length})
                </h2>
                <button
                  type="button"
                  onClick={abrirModalNovoCliente}
                  style={{ backgroundColor: corPrimaria }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Novo Cliente
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filtrar cliente por nome, bairro ou telefone..."
                  value={buscaCliente}
                  onChange={(e) => setBuscaCliente(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 outline-none"
                />
              </div>
            </div>

            <div className="space-y-3">
              {clientesFiltrados.map((cli) => {
                const nav = gerarLinksNavegacao(cli);
                return (
                  <div
                    key={cli.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-slate-900 dark:text-white">{cli.nome}</h3>
                        <a
                          href={normalizarWhatsAppUrl(cli.telefone_whatsapp)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5"
                        >
                          <Phone className="w-3 h-3" /> {cli.telefone_whatsapp}
                        </a>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <a
                          href={normalizarWhatsAppUrl(cli.telefone_whatsapp)}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => abrirModalEditarCliente(cli)}
                          aria-label="Editar cliente"
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        {cli.rua}, {cli.numero} — {cli.bairro}
                      </p>
                      <p>
                        {cli.cidade}/{cli.estado} {cli.cep ? `• CEP ${cli.cep}` : ''}
                      </p>
                      {cli.complemento_referencia && (
                        <p className="text-slate-500 dark:text-slate-400 mt-1">
                          Ref: {cli.complemento_referencia}
                        </p>
                      )}
                      {cli.observacoes && (
                        <p className="text-slate-500 dark:text-slate-400 mt-1 italic">
                          Obs: {cli.observacoes}
                        </p>
                      )}
                    </div>

                    {cli.aparelhos_info?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {cli.aparelhos_info.map((ap, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 text-[11px] font-semibold"
                          >
                            {ap.marca} {ap.modelo ? ap.modelo : ''} {ap.btus} ({ap.ambiente})
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <a
                        href={nav.googleMaps}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 text-xs font-bold"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Abrir no Maps
                      </a>
                      <a
                        href={nav.waze}
                        target="_blank"
                        rel="noreferrer"
                        style={{ backgroundColor: corPrimaria }}
                        className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-white text-xs font-bold"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Abrir no Waze
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* ================= ABA PREVENTIVA ================= */}
        {aba === 'preventiva' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Manutenção Preventiva & Alertas WhatsApp
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ciclos gerados por serviços concluídos ou contratos ativos.
              </p>

              <div className="grid grid-cols-3 gap-2 mt-3">
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-center">
                  <span className="block text-lg font-extrabold text-red-600 dark:text-red-400">
                    {preventivasPendentesAgrupadas.atrasadas.length}
                  </span>
                  <span className="text-[11px] font-bold text-red-700 dark:text-red-300">
                    Atrasadas
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-center">
                  <span className="block text-lg font-extrabold text-amber-600 dark:text-amber-400">
                    {preventivasPendentesAgrupadas.hoje.length}
                  </span>
                  <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    Para Hoje
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 text-center">
                  <span className="block text-lg font-extrabold text-sky-700 dark:text-sky-300">
                    {preventivasPendentesAgrupadas.proximas.length}
                  </span>
                  <span className="text-[11px] font-bold text-sky-800 dark:text-sky-200">
                    Próximas
                  </span>
                </div>
              </div>
            </div>

            {[
              {
                titulo: 'Atrasadas',
                itens: preventivasPendentesAgrupadas.atrasadas,
                badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
              },
              {
                titulo: 'Para Hoje',
                itens: preventivasPendentesAgrupadas.hoje,
                badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
              },
              {
                titulo: 'Próximas',
                itens: preventivasPendentesAgrupadas.proximas,
                badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
              },
            ].map((grupo) =>
              grupo.itens.length === 0 ? null : (
                <div key={grupo.titulo} className="space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                    {grupo.titulo} ({grupo.itens.length})
                  </h3>

                  {grupo.itens.map((item) => {
                    const ultimoLog = logsWhatsApp.find((l) => l.manutencao_id === item.id);
                    const mesesAtual =
                      prazosPreventivaMeses[item.id] ??
                      item.intervalo_meses ??
                      (item.contratos?.periodicidade
                        ? MESES_POR_PERIODICIDADE[item.contratos.periodicidade]
                        : 3);
                    const dataAtualCard = datasPreventivaEdit[item.id] ?? item.data_prevista;

                    return (
                      <div
                        key={item.id}
                        className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-3 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${grupo.badgeClass}`}
                            >
                              Prevista: {formatarDataBR(item.data_prevista)}
                            </span>
                            <h4 className="mt-1.5 font-extrabold text-sm text-slate-900 dark:text-white">
                              {item.clientes?.nome || 'Cliente'}
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {item.contrato_id ? 'Contrato recorrente' : 'Manutenção avulsa'} •
                              Ciclo de {mesesAtual} {mesesAtual === 1 ? 'mês' : 'meses'}
                            </p>
                          </div>

                          {ultimoLog && (
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                                ultimoLog.status_envio === 'enviado'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : ultimoLog.status_envio === 'falhou'
                                  ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              WhatsApp: {ultimoLog.status_envio}
                            </span>
                          )}
                        </div>

                        {/* Ajuste de Prazo em Meses e Data */}
                        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                          <div className="min-w-0">
                            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                              Próximo ciclo (meses)
                            </label>
                            <select
                              value={mesesAtual}
                              onChange={(e) =>
                                atualizarPrazoOuDataPreventiva(item, Number(e.target.value))
                              }
                              className="w-full min-w-0 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                            >
                              {[1, 2, 3, 4, 6, 12].map((m) => (
                                <option key={m} value={m}>
                                  {m} {m === 1 ? 'mês' : 'meses'}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="min-w-0">
                            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                              Data Prevista
                            </label>
                            <input
                              type="date"
                              value={dataAtualCard}
                              onChange={(e) =>
                                atualizarPrazoOuDataPreventiva(item, mesesAtual, e.target.value)
                              }
                              className="w-full min-w-0 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => concluirPreventivaEAgendarProxima(item)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Realizada (+{mesesAtual}m)
                          </button>

                          <button
                            type="button"
                            disabled={disparandoWhatsAppId === item.id}
                            onClick={() => dispararWhatsAppPreventivaAgora(item)}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 border border-sky-200 dark:border-sky-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            {disparandoWhatsAppId === item.id ? 'Enviando...' : 'Notificar'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {preventivas.filter((p) => p.status === 'pendente').length === 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhuma manutenção preventiva pendente no momento.
              </div>
            )}
          </div>
        )}

        {/* ================= ABA CONTRATOS ================= */}
        {aba === 'contratos' && (
          <div className="space-y-3">
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Contratos ({contratos.length})
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Recorrência automática de manutenção
                </p>
              </div>
              <button
                type="button"
                onClick={abrirModalNovoContrato}
                style={{ backgroundColor: corPrimaria }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo Contrato
              </button>
            </div>

            {contratos.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhum contrato cadastrado.
              </div>
            ) : (
              contratos.map((con) => (
                <div
                  key={con.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          con.status === 'ativo'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {con.status} • {LABEL_PERIODICIDADE[con.periodicidade]}
                      </span>
                      <h3 className="mt-1.5 font-extrabold text-sm text-slate-900 dark:text-white">
                        {con.clientes?.nome}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Próxima execução: <strong>{formatarDataBR(con.proxima_execucao)}</strong> •{' '}
                        {formatarMoeda(Number(con.valor_recorrente))}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => abrirModalEditarContrato(con)}
                        aria-label="Editar contrato"
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setContratoExcluirAlvo(con)}
                        aria-label="Excluir contrato"
                        className="p-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ================= ABA FINANCEIRO ================= */}
        {aba === 'financeiro' && (
          <div className="space-y-3.5 w-full max-w-full overflow-hidden">
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-full overflow-hidden">
              <p className="text-xs font-extrabold text-slate-800 dark:text-slate-200 mb-2">
                Período de Análise
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
                {(['hoje', 'semana', 'mes', 'personalizado'] as FiltroPeriodo[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setFiltroPeriodo(p)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold capitalize cursor-pointer truncate ${
                      filtroPeriodo === p
                        ? 'bg-slate-900 text-white dark:bg-sky-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              {filtroPeriodo === 'personalizado' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3 w-full">
                  <div className="min-w-0">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Início
                    </label>
                    <input
                      type="date"
                      value={dataInicioCustom}
                      onChange={(e) => setDataInicioCustom(e.target.value)}
                      className="w-full min-w-0 max-w-full box-border px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Fim
                    </label>
                    <input
                      type="date"
                      value={dataFimCustom}
                      onChange={(e) => setDataFimCustom(e.target.value)}
                      className="w-full min-w-0 max-w-full box-border px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/70 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">
                  Renda Realizada (Feitos)
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                  {resumoFinanceiro.qtdFeitos} concluídos
                </span>
              </div>
              <p className="mt-2 text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {formatarMoeda(resumoFinanceiro.rendaRealizada)}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-sky-700 dark:text-sky-400">
                  Valor Pendente (Não Feitos)
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-xs font-bold">
                  {resumoFinanceiro.qtdPendentes} pendentes
                </span>
              </div>
              <p className="mt-2 text-3xl font-extrabold text-[#1D4ED8] dark:text-sky-400">
                {formatarMoeda(resumoFinanceiro.valorPendente)}
              </p>
            </div>

            <div
              style={{ backgroundColor: corPrimaria }}
              className="text-white p-5 rounded-2xl shadow-md"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-white/80">
                  Previsão Total do Período
                </span>
                <TrendingUp className="w-5 h-5 text-white/90" />
              </div>
              <p className="mt-2 text-3xl font-extrabold">
                {formatarMoeda(resumoFinanceiro.previsaoTotal)}
              </p>
              <p className="mt-1 text-xs text-white/80">
                Total de {resumoFinanceiro.qtdFeitos + resumoFinanceiro.qtdPendentes} serviços
                registrados
              </p>
            </div>
          </div>
        )}

        {/* ================= ABA VALORES (GESTOR) ================= */}
        {aba === 'valores' && usuario.perfil === 'gestor' && (
          <div className="space-y-3.5">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Tabela de Valores Padrão
              </h2>

              <div className="space-y-2.5">
                {Object.entries(precosEditaveis).map(([nomeTipo, dados]) => (
                  <div
                    key={nomeTipo}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                  >
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <input
                        type="checkbox"
                        checked={dados.ativo}
                        onChange={(e) =>
                          setPrecosEditaveis((prev) => ({
                            ...prev,
                            [nomeTipo]: { ...dados, ativo: e.target.checked },
                          }))
                        }
                      />
                      {nomeTipo}
                    </label>

                    <div className="flex items-center gap-1">
                      <span className="text-xs font-bold text-slate-500">R$</span>
                      <input
                        type="number"
                        step="0.01"
                        value={dados.valor_padrao}
                        onChange={(e) =>
                          setPrecosEditaveis((prev) => ({
                            ...prev,
                            [nomeTipo]: {
                              ...dados,
                              valor_padrao: parseFloat(e.target.value) || 0,
                            },
                          }))
                        }
                        className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-right"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={salvandoPrecos}
                onClick={salvarTabelaPrecos}
                style={{ backgroundColor: corPrimaria }}
                className="w-full py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {salvandoPrecos ? 'Salvando...' : 'Salvar Tabela de Valores'}
              </button>
            </div>

            <form
              onSubmit={adicionarNovoTipoServicoPreco}
              className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <h3 className="text-xs font-extrabold uppercase text-slate-600 dark:text-slate-300">
                + Adicionar Novo Tipo de Serviço
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  required
                  placeholder="Nome (ex: Higienização)"
                  value={novoTipoServicoNome}
                  onChange={(e) => setNovoTipoServicoNome(e.target.value)}
                  className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
                <input
                  required
                  type="number"
                  step="0.01"
                  placeholder="Valor (R$)"
                  value={novoTipoServicoValor}
                  onChange={(e) => setNovoTipoServicoValor(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Adicionar à Lista
              </button>
            </form>
          </div>
        )}

        {/* ================= ABA EQUIPE (GESTOR) ================= */}
        {aba === 'equipe' && usuario.perfil === 'gestor' && (
          <div className="space-y-3">
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Equipe ({tecnicos.length})
              </h2>
              <button
                type="button"
                onClick={() => setModalFuncionario(true)}
                style={{ backgroundColor: corPrimaria }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo Funcionário
              </button>
            </div>

            {tecnicos.map((func) => (
              <div
                key={func.id}
                className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                    {func.nome}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {func.email} • {func.perfil === 'gestor' ? 'Gestor' : 'Técnico'}
                  </p>
                </div>

                {func.id !== usuario.id && (
                  <button
                    type="button"
                    onClick={() => removerFuncionario(func)}
                    aria-label="Excluir funcionário"
                    className="p-2 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Navegação Inferior */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-2 py-2 flex justify-around z-30">
        {abasDisponiveis.map((item) => {
          const ativa = aba === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setAba(item.id)}
              style={ativa ? { color: corPrimaria } : undefined}
              className={`relative flex flex-col items-center gap-1 py-1 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer transition ${
                ativa
                  ? 'bg-sky-50/80 dark:bg-slate-800'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="absolute -top-0.5 right-1 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-extrabold flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ================= MODAL CLIENTE (NOVO / EDITAR) ================= */}
      {modalCliente && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={salvarCliente}
            className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {clienteEditandoId ? 'Editar Cliente' : 'Cadastrar Cliente & Localização'}
            </h3>

            <input
              required
              placeholder="Nome completo do cliente"
              value={novoCliente.nome}
              onChange={(e) => setNovoCliente({ ...novoCliente, nome: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            <input
              required
              placeholder="Telefone / WhatsApp (ex: 5562999990000)"
              value={novoCliente.telefone_whatsapp}
              onChange={(e) =>
                setNovoCliente({ ...novoCliente, telefone_whatsapp: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="CEP (auto-preenche)"
                value={novoCliente.cep}
                onChange={(e) => {
                  setNovoCliente({ ...novoCliente, cep: e.target.value });
                  buscarCepHTTPS(e.target.value);
                }}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <button
                type="button"
                onClick={capturarGpsAtual}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-sky-50 dark:bg-sky-950 text-sky-900 dark:text-sky-200 text-xs font-bold cursor-pointer"
              >
                <Crosshair className="w-4 h-4" />
                {novoCliente.latitude ? 'GPS Capturado!' : 'Capturar GPS'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                required
                placeholder="Rua / Avenida"
                value={novoCliente.rua}
                onChange={(e) => setNovoCliente({ ...novoCliente, rua: e.target.value })}
                className="col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                required
                placeholder="Nº"
                value={novoCliente.numero}
                onChange={(e) => setNovoCliente({ ...novoCliente, numero: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Bairro"
                value={novoCliente.bairro}
                onChange={(e) => setNovoCliente({ ...novoCliente, bairro: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                required
                placeholder="Cidade"
                value={novoCliente.cidade}
                onChange={(e) => setNovoCliente({ ...novoCliente, cidade: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>

            <input
              placeholder="Complemento / Ponto de referência"
              value={novoCliente.complemento_referencia}
              onChange={(e) =>
                setNovoCliente({ ...novoCliente, complemento_referencia: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            <input
              placeholder="Observações de acesso (portão, interfone...)"
              value={novoCliente.observacoes}
              onChange={(e) => setNovoCliente({ ...novoCliente, observacoes: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            {config?.campos_extras_aparelho !== false && (
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Aparelho Principal
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Marca (ex: Daikin, LG)"
                    value={novoCliente.marca_aparelho}
                    onChange={(e) =>
                      setNovoCliente({ ...novoCliente, marca_aparelho: e.target.value })
                    }
                    className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    placeholder="Modelo (ex: Inverter)"
                    value={novoCliente.modelo_aparelho}
                    onChange={(e) =>
                      setNovoCliente({ ...novoCliente, modelo_aparelho: e.target.value })
                    }
                    className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    placeholder="BTUs (ex: 12.000 BTUs)"
                    value={novoCliente.btus_aparelho}
                    onChange={(e) =>
                      setNovoCliente({ ...novoCliente, btus_aparelho: e.target.value })
                    }
                    className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    placeholder="Ambiente (ex: Sala)"
                    value={novoCliente.ambiente_aparelho}
                    onChange={(e) =>
                      setNovoCliente({ ...novoCliente, ambiente_aparelho: e.target.value })
                    }
                    className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalCliente(false)}
                className="px-4 py-2 text-xs font-bold text-slate-500 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ backgroundColor: corPrimaria }}
                className="px-5 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer"
              >
                Salvar Cliente
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL SERVIÇO (NOVO / EDITAR) ================= */}
      {modalServico && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={salvarServico}
            className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {servicoEditandoId ? 'Editar Serviço' : 'Agendar Serviço'}
            </h3>

            <select
              required
              value={novoServico.cliente_id}
              onChange={(e) => setNovoServico({ ...novoServico, cliente_id: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              <option value="">Selecione o cliente...</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} — {c.bairro}
                </option>
              ))}
            </select>

            {clienteSelecionadoNovoServico && (
              <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-xs text-sky-900 dark:text-sky-200 flex items-center gap-2">
                <MapPin className="w-4 h-4 shrink-0" />
                <span>
                  {clienteSelecionadoNovoServico.rua}, {clienteSelecionadoNovoServico.numero} (
                  {clienteSelecionadoNovoServico.cidade})
                </span>
              </div>
            )}

            {/* Data e Horário espaçados sem sobreposição */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
              <div className="min-w-0">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Data
                </label>
                <input
                  type="date"
                  required
                  value={novoServico.data_agendamento}
                  onChange={(e) =>
                    setNovoServico({ ...novoServico, data_agendamento: e.target.value })
                  }
                  className="w-full min-w-0 max-w-full box-border px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Horário
                </label>
                <input
                  type="time"
                  required
                  value={novoServico.hora_agendamento}
                  onChange={(e) =>
                    setNovoServico({ ...novoServico, hora_agendamento: e.target.value })
                  }
                  className="w-full min-w-0 max-w-full box-border px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Tipo de Serviço
                </label>
                <select
                  value={novoServico.tipo_servico}
                  onChange={(e) => {
                    const tipo = e.target.value;
                    const precoSugerido = precosEditaveis[tipo]?.valor_padrao;
                    setNovoServico({
                      ...novoServico,
                      tipo_servico: tipo,
                      valor:
                        precoSugerido !== undefined
                          ? precoSugerido.toFixed(2)
                          : novoServico.valor,
                    });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  {Object.entries(precosEditaveis)
                    .filter(([, cfg]) => cfg.ativo)
                    .map(([nome]) => (
                      <option key={nome} value={nome}>
                        {nome}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="Valor (R$)"
                  value={novoServico.valor}
                  onChange={(e) => setNovoServico({ ...novoServico, valor: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Frequência Preventiva (gerada ao concluir)
              </label>
              <select
                value={novoServico.periodicidade_preventiva}
                onChange={(e) =>
                  setNovoServico({
                    ...novoServico,
                    periodicidade_preventiva: e.target.value as PeriodicidadePreventivaServico,
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="nenhuma">Nenhuma (serviço único)</option>
                <option value="bimestral">Bimestral (a cada 2 meses)</option>
                <option value="trimestral">Trimestral (a cada 3 meses)</option>
                <option value="semestral">Semestral (a cada 6 meses)</option>
                <option value="anual">Anual (a cada 12 meses)</option>
              </select>
            </div>

            <select
              value={novoServico.tecnico_id}
              onChange={(e) => setNovoServico({ ...novoServico, tecnico_id: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              {tecnicos
                .filter((t) => t.ativo)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    Técnico: {t.nome}
                  </option>
                ))}
            </select>

            <textarea
              rows={2}
              placeholder="Descrição técnica do serviço..."
              value={novoServico.descricao}
              onChange={(e) => setNovoServico({ ...novoServico, descricao: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalServico(false)}
                className="px-4 py-2 text-xs font-bold text-slate-500 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ backgroundColor: corPrimaria }}
                className="px-5 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer"
              >
                {servicoEditandoId ? 'Salvar Alterações' : 'Confirmar Agendamento'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= MODAL CONTRATO (NOVO / EDITAR) ================= */}
      {modalContrato && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={salvarContrato}
            className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md max-h-[90vh] overflow-y-auto p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {contratoEditandoId ? 'Editar Contrato' : 'Novo Contrato Preventivo'}
            </h3>

            <select
              required
              value={novoContrato.cliente_id}
              onChange={(e) => setNovoContrato({ ...novoContrato, cliente_id: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            >
              <option value="">Selecione o cliente...</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} — {c.telefone_whatsapp}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Periodicidade
                </label>
                <select
                  value={novoContrato.periodicidade}
                  onChange={(e) =>
                    setNovoContrato({
                      ...novoContrato,
                      periodicidade: e.target.value as PeriodicidadeContrato,
                    })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value="mensal">Mensal</option>
                  <option value="bimestral">Bimestral</option>
                  <option value="trimestral">Trimestral</option>
                  <option value="semestral">Semestral</option>
                  <option value="anual">Anual</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Valor Recorrente (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={novoContrato.valor_recorrente}
                  onChange={(e) =>
                    setNovoContrato({ ...novoContrato, valor_recorrente: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Data de Início
                </label>
                <input
                  type="date"
                  required
                  value={novoContrato.data_inicio}
                  onChange={(e) =>
                    setNovoContrato({ ...novoContrato, data_inicio: e.target.value })
                  }
                  className="w-full min-w-0 max-w-full box-border px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="min-w-0">
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Data de Renovação
                </label>
                <input
                  type="date"
                  required
                  value={novoContrato.data_renovacao}
                  onChange={(e) =>
                    setNovoContrato({ ...novoContrato, data_renovacao: e.target.value })
                  }
                  className="w-full min-w-0 max-w-full box-border px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-xs text-sky-900 dark:text-sky-200">
              Próxima execução calculada:{' '}
              <strong>
                {formatarDataBR(
                  calcularProximaData(novoContrato.data_inicio, novoContrato.periodicidade)
                )}
              </strong>
            </div>

            {!contratoEditandoId && (
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={novoContrato.criar_proxima_execucao}
                    onChange={(e) =>
                      setNovoContrato({
                        ...novoContrato,
                        criar_proxima_execucao: e.target.checked,
                      })
                    }
                  />
                  Lançar próxima execução automaticamente na Agenda
                </label>

                {novoContrato.criar_proxima_execucao && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Horário na Agenda
                    </label>
                    <input
                      type="time"
                      value={novoContrato.hora_primeira_execucao}
                      onChange={(e) =>
                        setNovoContrato({
                          ...novoContrato,
                          hora_primeira_execucao: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalContrato(false)}
                className="px-4 py-2 text-xs font-bold text-slate-500 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ backgroundColor: corPrimaria }}
                className="px-5 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer"
              >
                Salvar Contrato
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= CONFIRMAÇÃO EXCLUIR CONTRATO ================= */}
      {contratoExcluirAlvo && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 max-w-sm w-full border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-red-600">
              <ShieldAlert className="w-5 h-5" />
              <h4 className="font-extrabold text-sm">Excluir Contrato?</h4>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Deseja realmente remover o contrato de{' '}
              <strong>{contratoExcluirAlvo.clientes?.nome}</strong>? Esta ação não pode ser
              desfeita.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setContratoExcluirAlvo(null)}
                className="px-3.5 py-2 text-xs font-bold text-slate-500 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarExcluirContrato}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL NOVO FUNCIONÁRIO ================= */}
      {modalFuncionario && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={cadastrarNovoFuncionario}
            className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md p-5 space-y-3 border border-slate-200 dark:border-slate-800"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Cadastrar Funcionário
            </h3>

            <input
              required
              placeholder="Nome completo"
              value={novoFuncionario.nome}
              onChange={(e) => setNovoFuncionario({ ...novoFuncionario, nome: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            <input
              required
              type="email"
              placeholder="E-mail de acesso"
              value={novoFuncionario.email}
              onChange={(e) =>
                setNovoFuncionario({ ...novoFuncionario, email: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            <input
              required
              type="password"
              minLength={6}
              placeholder="Senha inicial (mín. 6 caracteres)"
              value={novoFuncionario.senha}
              onChange={(e) =>
                setNovoFuncionario({ ...novoFuncionario, senha: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Telefone / WhatsApp"
                value={novoFuncionario.telefone}
                onChange={(e) =>
                  setNovoFuncionario({ ...novoFuncionario, telefone: e.target.value })
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <select
                value={novoFuncionario.perfil}
                onChange={(e) =>
                  setNovoFuncionario({
                    ...novoFuncionario,
                    perfil: e.target.value as PerfilUsuario,
                  })
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              >
                <option value="tecnico">Técnico</option>
                <option value="gestor">Gestor</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalFuncionario(false)}
                className="px-4 py-2 text-xs font-bold text-slate-500 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvandoFuncionario}
                style={{ backgroundColor: corPrimaria }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {salvandoFuncionario ? 'Cadastrando...' : 'Salvar Funcionário'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}