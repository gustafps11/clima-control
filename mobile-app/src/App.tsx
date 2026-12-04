import React, { useEffect, useMemo, useState } from 'react';
import { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import {
  Calendar,
  Users,
  DollarSign,
  FileText,
  ShieldCheck,
  UserPlus,
  MapPin,
  Navigation,
  CheckCircle2,
  Circle,
  Plus,
  Phone,
  LogOut,
  Wrench,
  Clock,
  TrendingUp,
  Search,
  Edit3,
  Trash2,
  MessageCircle,
  Sun,
  Moon,
  Send,
  AlertTriangle,
  Check,
  X,
} from 'lucide-react';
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
  StatusContrato,
  ManutencaoPreventiva,
  LogWhatsAppPreventiva,
  PerfilUsuario,
} from '../../shared/types';

type AbaMobile = 'agenda' | 'clientes' | 'contratos' | 'preventiva' | 'financeiro' | 'equipe';
type FiltroPeriodo = 'hoje' | 'semana' | 'mes' | 'personalizado';
type FiltroStatusAgenda = 'todos' | 'pendentes' | 'feitos';

function formatarMoeda(valor: number): string {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function deslocarDiasISO(dataISO: string, deltaDias: number): string {
  const dt = new Date(`${dataISO}T12:00:00`);
  dt.setDate(dt.getDate() + deltaDias);
  return dt.toISOString().split('T')[0];
}

function adicionarMesesISO(dataBaseISO: string, meses: number): string {
  const base = dataBaseISO || new Date().toISOString().split('T')[0];
  const dt = new Date(`${base}T12:00:00`);
  const qtdMeses = Math.max(1, Math.min(60, Number(meses) || 3));
  dt.setMonth(dt.getMonth() + qtdMeses);
  return dt.toISOString().split('T')[0];
}

function periodicidadeParaMeses(periodicidade: PeriodicidadeContrato): number {
  if (periodicidade === 'mensal') return 1;
  if (periodicidade === 'trimestral') return 3;
  if (periodicidade === 'semestral') return 6;
  return 12;
}

function calcularProximaData(dataBaseISO: string, periodicidade: PeriodicidadeContrato): string {
  return adicionarMesesISO(dataBaseISO, periodicidadeParaMeses(periodicidade));
}

function formatarDataBR(dataISO: string | null | undefined): string {
  if (!dataISO) return '—';
  const partes = dataISO.split('-');
  if (partes.length !== 3) return dataISO;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function normalizarTelefoneWhatsApp(telefone: string | null | undefined): string {
  const digitos = (telefone || '').replace(/\D/g, '');
  if (!digitos) return '';
  return digitos.startsWith('55') && digitos.length >= 12 ? digitos : `55${digitos}`;
}

function gerarLinkWhatsApp(telefone: string | null | undefined, texto?: string): string {
  const numero = normalizarTelefoneWhatsApp(telefone);
  if (!numero) return '';
  const query = texto ? `?text=${encodeURIComponent(texto)}` : '';
  return `https://wa.me/${numero}${query}`;
}

function gerarLinksNavegacao(cliente: Cliente) {
  const enderecoTexto = encodeURIComponent(
    `${cliente.rua}, ${cliente.numero} - ${cliente.bairro}, ${cliente.cidade} - ${cliente.estado}`
  );
  const queryCoord =
    cliente.latitude && cliente.longitude ? `${cliente.latitude},${cliente.longitude}` : enderecoTexto;

  return {
    googleMaps:
      cliente.link_maps || `https://www.google.com/maps/search/?api=1&query=${queryCoord}`,
    waze: `https://waze.com/ul?q=${queryCoord}&navigate=yes`,
  };
}

function ehServicoDeLimpezaOuManutencao(tipoServico: string | null | undefined): boolean {
  const normalizado = (tipoServico || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return normalizado.includes('limpeza') || normalizado.includes('manutenc');
}

function MarcaEmpresa({
  empresa,
  config,
  size = 40,
  subtitle,
}: {
  empresa: Empresa | null;
  config: ConfiguracaoAmbiente | null;
  size?: number;
  subtitle?: string;
}) {
  if (config && config.exibir_logo_topo === false) {
    return null;
  }

  if (empresa?.logo_url) {
    return (
      <div className="flex items-center gap-3 select-none">
        <img
          src={empresa.logo_url}
          alt={`Logo ${empresa.nome}`}
          style={{ width: size, height: size }}
          className="rounded-xl border border-slate-200/80 bg-white object-contain p-1 dark:border-slate-700"
        />
        {subtitle && <span className="text-xs font-semibold opacity-75">{subtitle}</span>}
      </div>
    );
  }

  return <ClimaControlLogo size={size} showText={Boolean(subtitle)} subtitle={subtitle} />;
}

export default function MobileFieldApp() {
  const hojeISO = new Date().toISOString().split('T')[0];

  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [config, setConfig] = useState<ConfiguracaoAmbiente | null>(null);

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [manterConectado, setManterConectado] = useState(true);
  const [erroAuth, setErroAuth] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tipo: 'ok' | 'erro';
    texto: string;
  } | null>(null);

  const [temaEscuro, setTemaEscuro] = useState<boolean>(() => {
    try {
      return localStorage.getItem('climacontrol_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [aba, setAba] = useState<AbaMobile>('agenda');
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [tecnicos, setTecnicos] = useState<Usuario[]>([]);
  const [funcionariosEmpresa, setFuncionariosEmpresa] = useState<Usuario[]>([]);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [preventivas, setPreventivas] = useState<ManutencaoPreventiva[]>([]);
  const [logsWhatsApp, setLogsWhatsApp] = useState<LogWhatsAppPreventiva[]>([]);
  const [disparandoWhatsAppId, setDisparandoWhatsAppId] = useState<string | null>(null);

  const [intervaloPorPreventiva, setIntervaloPorPreventiva] = useState<Record<string, number>>({});
  const [dataPrevistaPorPreventiva, setDataPrevistaPorPreventiva] = useState<Record<string, string>>(
    {}
  );

  const [dataFiltroAgenda, setDataFiltroAgenda] = useState<string>(hojeISO);
  const [filtroStatusAgenda, setFiltroStatusAgenda] = useState<FiltroStatusAgenda>('todos');
  const [buscaServico, setBuscaServico] = useState<string>('');
  const [filtroPeriodo, setFiltroPeriodo] = useState<FiltroPeriodo>('mes');
  const [dataInicioCustom, setDataInicioCustom] = useState<string>(hojeISO);
  const [dataFimCustom, setDataFimCustom] = useState<string>(deslocarDiasISO(hojeISO, 30));

  const [modalCliente, setModalCliente] = useState(false);
  const [clienteEditandoId, setClienteEditandoId] = useState<string | null>(null);
  const [formCliente, setFormCliente] = useState({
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

  const [modalServico, setModalServico] = useState(false);
  const [servicoEditandoId, setServicoEditandoId] = useState<string | null>(null);
  const [formServico, setFormServico] = useState({
    cliente_id: '',
    tecnico_id: '',
    data_agendamento: hojeISO,
    hora_agendamento: '09:00',
    tipo_servico: 'Limpeza' as TipoServicoHVAC,
    descricao: '',
    valor: '250.00',
    intervalo_meses: '3',
  });

  const [modalContrato, setModalContrato] = useState(false);
  const [formContrato, setFormContrato] = useState({
    cliente_id: '',
    periodicidade: 'trimestral' as PeriodicidadeContrato,
    data_inicio: hojeISO,
    data_renovacao: calcularProximaData(hojeISO, 'anual'),
    proxima_execucao: calcularProximaData(hojeISO, 'trimestral'),
    valor_recorrente: '350.00',
    dias_antecedencia_alerta: '3',
    status: 'ativo' as StatusContrato,
    observacoes: '',
  });
  const [contratoParaExcluir, setContratoParaExcluir] = useState<Contrato | null>(null);

  const [modalFuncionario, setModalFuncionario] = useState(false);
  const [formFuncionario, setFormFuncionario] = useState({
    nome: '',
    email: '',
    senha: '',
    telefone: '',
    perfil: 'tecnico' as Extract<PerfilUsuario, 'gestor' | 'tecnico'>,
  });

  const corPrimaria = useMemo(() => {
    const cor = config?.cor_primaria_custom?.trim();
    if (cor && /^#[0-9A-Fa-f]{3,8}$/.test(cor)) return cor;
    return '#1E3A8A';
  }, [config?.cor_primaria_custom]);

  const ehGestor = usuario?.perfil === 'gestor';

  useEffect(() => {
    if (!ehGestor && aba === 'equipe') {
      setAba('agenda');
    }
  }, [ehGestor, aba]);

  useEffect(() => {
    try {
      localStorage.setItem('climacontrol_theme', temaEscuro ? 'dark' : 'light');
    } catch {
      // Ignora erro de storage em modo restrito
    }
  }, [temaEscuro]);

  useEffect(() => {
    iniciarSessaoMobile();
  }, []);

  useEffect(() => {
    if (!empresa?.id) return;

    const channel = supabase
      .channel(`empresa-realtime-${empresa.id}`)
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
          table: 'contratos',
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
          event: '*',
          schema: 'public',
          table: 'logs_whatsapp_preventiva',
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
          table: 'usuarios',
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
          table: 'empresas',
          filter: `id=eq.${empresa.id}`,
        },
        (payload: RealtimePostgresChangesPayload<Empresa>) => {
          if (payload.new && 'id' in payload.new) {
            setEmpresa(payload.new as Empresa);
          }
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

  function mostrarFeedback(tipo: 'ok' | 'erro', texto: string) {
    setFeedbackBanner({ tipo, texto });
    setTimeout(() => {
      setFeedbackBanner((atual) => (atual?.texto === texto ? null : atual));
    }, 4500);
  }

  async function iniciarSessaoMobile() {
    setCarregando(true);
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        await carregarContextoEmpresa(data.session.user.id);
      }
    } finally {
      setCarregando(false);
    }
  }

  async function carregarContextoEmpresa(userId: string) {
    const { data: usr, error } = await supabase
      .from('usuarios')
      .select('*, empresas(*)')
      .eq('id', userId)
      .single();

    if (error || !usr || !usr.empresa_id || !usr.ativo || !usr.empresas?.ativo) {
      setErroAuth('Usuário inativo ou empresa suspensa pelo administrador.');
      await supabase.auth.signOut();
      setUsuario(null);
      setEmpresa(null);
      return;
    }

    setUsuario(usr as Usuario);
    setEmpresa(usr.empresas as Empresa);

    const { data: cfg } = await supabase
      .from('configuracoes_ambiente')
      .select('*')
      .eq('empresa_id', usr.empresa_id)
      .single();

    if (cfg) setConfig(cfg as ConfiguracaoAmbiente);

    await carregarDadosOperacionais(usr.empresa_id);
  }

  async function carregarDadosOperacionais(empresaId: string) {
    const [cliRes, srvRes, usrRes, ctrRes, prvRes, logRes] = await Promise.all([
      supabase
        .from('clientes')
        .select('*')
        .eq('empresa_id', empresaId)
        .order('nome', { ascending: true }),
      supabase
        .from('servicos')
        .select('*, clientes(*), tecnico:usuarios!servicos_tecnico_id_fkey(id, nome)')
        .eq('empresa_id', empresaId)
        .order('data_agendamento', { ascending: true })
        .order('hora_agendamento', { ascending: true }),
      supabase
        .from('usuarios')
        .select('id, nome, email, perfil, telefone, ativo, empresa_id, criado_em')
        .eq('empresa_id', empresaId)
        .order('nome', { ascending: true }),
      supabase
        .from('contratos')
        .select('*, clientes(*)')
        .eq('empresa_id', empresaId)
        .order('proxima_execucao', { ascending: true }),
      supabase
        .from('manutencoes_preventivas')
        .select(
          '*, clientes(*), contratos(id, periodicidade, status, valor_recorrente, dias_antecedencia_alerta)'
        )
        .eq('empresa_id', empresaId)
        .order('data_prevista', { ascending: true }),
      supabase
        .from('logs_whatsapp_preventiva')
        .select('*')
        .eq('empresa_id', empresaId)
        .order('criado_em', { ascending: false })
        .limit(60),
    ]);

    if (cliRes.data) setClientes(cliRes.data as Cliente[]);
    if (srvRes.data) setServicos(srvRes.data as unknown as Servico[]);
    if (usrRes.data) {
      const listaUsuarios = usrRes.data as Usuario[];
      setFuncionariosEmpresa(listaUsuarios);
      setTecnicos(listaUsuarios.filter((u) => u.ativo));
    }
    if (ctrRes.data) setContratos(ctrRes.data as unknown as Contrato[]);
    if (prvRes.data) {
      const listaPrv = prvRes.data as unknown as ManutencaoPreventiva[];
      setPreventivas(listaPrv);
      setIntervaloPorPreventiva((prev) => {
        const proximo = { ...prev };
        listaPrv.forEach((p) => {
          if (!proximo[p.id]) {
            const mesesContrato = p.contratos?.periodicidade
              ? periodicidadeParaMeses(p.contratos.periodicidade)
              : 3;
            proximo[p.id] = Number((p as any).intervalo_meses || mesesContrato || 3);
          }
        });
        return proximo;
      });
      setDataPrevistaPorPreventiva((prev) => {
        const proximo = { ...prev };
        listaPrv.forEach((p) => {
          if (!proximo[p.id]) {
            proximo[p.id] = p.data_prevista;
          }
        });
        return proximo;
      });
    }
    if (logRes.data) setLogsWhatsApp(logRes.data as LogWhatsAppPreventiva[]);
  }

  async function handleLoginMobile(e: React.FormEvent) {
    e.preventDefault();
    setErroAuth('');
    setCarregando(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: senha,
      });
      if (error || !data.user) {
        setErroAuth(error?.message || 'Credenciais inválidas.');
        return;
      }

      if (!manterConectado) {
        sessionStorage.setItem('climacontrol_ephemeral_session', '1');
      } else {
        sessionStorage.removeItem('climacontrol_ephemeral_session');
      }

      await carregarContextoEmpresa(data.user.id);
    } finally {
      setCarregando(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setUsuario(null);
    setEmpresa(null);
    setConfig(null);
  }

  function abrirModalNovoFuncionario() {
    setFormFuncionario({
      nome: '',
      email: '',
      senha: '',
      telefone: '',
      perfil: 'tecnico',
    });
    setModalFuncionario(true);
  }

  async function criarFuncionarioEmpresa(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa?.id || !ehGestor) return;
    setSalvando(true);

    try {
      const emailLimpo = formFuncionario.email.trim();
      const ephemeral = createEphemeralAuthClient();
      const { data: signUpData, error: signUpError } = await ephemeral.auth.signUp({
        email: emailLimpo,
        password: formFuncionario.senha,
        options: { data: { nome: formFuncionario.nome.trim() } },
      });

      if (signUpError || !signUpData.user) {
        throw new Error(signUpError?.message || 'Não foi possível criar o acesso do funcionário.');
      }

      const { error: insertError } = await supabase.from('usuarios').insert({
        id: signUpData.user.id,
        empresa_id: empresa.id,
        nome: formFuncionario.nome.trim(),
        email: emailLimpo,
        perfil: formFuncionario.perfil,
        telefone: formFuncionario.telefone.trim() || null,
        ativo: true,
      });

      if (insertError) {
        throw new Error(insertError.message);
      }

      setModalFuncionario(false);
      mostrarFeedback('ok', `Funcionário "${formFuncionario.nome.trim()}" cadastrado com sucesso.`);
      await carregarDadosOperacionais(empresa.id);
    } catch (err: any) {
      mostrarFeedback('erro', err?.message || 'Erro ao cadastrar funcionário.');
    } finally {
      setSalvando(false);
    }
  }

  async function alternarStatusFuncionario(func: Usuario) {
    if (!empresa?.id || !ehGestor) return;
    if (func.id === usuario?.id) {
      mostrarFeedback('erro', 'Você não pode desativar o próprio usuário logado.');
      return;
    }

    const { error } = await supabase
      .from('usuarios')
      .update({ ativo: !func.ativo })
      .eq('id', func.id)
      .eq('empresa_id', empresa.id);

    if (error) {
      mostrarFeedback('erro', error.message || 'Erro ao alterar status do funcionário.');
      return;
    }

    mostrarFeedback(
      'ok',
      `Status de ${func.nome} alterado para ${!func.ativo ? 'Ativo' : 'Inativo'}.`
    );
    await carregarDadosOperacionais(empresa.id);
  }

  const tiposServicoDisponiveis = useMemo(() => {
    const padrao: TipoServicoHVAC[] = [
      'Limpeza',
      'Instalacao',
      'Manutencao',
      'Recarga de Gas',
      'Reparo',
    ];
    const mapaConfig = config?.precos_servicos_padrao;
    if (!mapaConfig) return padrao;

    const ativos = Object.entries(mapaConfig)
      .filter(([, cfg]) => cfg?.ativo !== false)
      .map(([nome]) => nome);

    return ativos.length > 0 ? ativos : padrao;
  }, [config?.precos_servicos_padrao]);

  function obterValorPadraoTipo(tipo: string): string {
    const cfgTipo = config?.precos_servicos_padrao?.[tipo];
    if (cfgTipo && typeof cfgTipo.valor_padrao === 'number') {
      return cfgTipo.valor_padrao.toFixed(2);
    }
    return '250.00';
  }

  async function registrarProximaPreventivaDeServico({
    empresaId,
    clienteId,
    servicoId,
    dataBaseISO,
    tipoServico,
    intervaloMeses,
  }: {
    empresaId: string;
    clienteId: string;
    servicoId: string;
    dataBaseISO: string;
    tipoServico: string;
    intervaloMeses: number;
  }): Promise<string | null> {
    if (!ehServicoDeLimpezaOuManutencao(tipoServico)) return null;

    const meses = Math.max(1, Math.min(60, Number(intervaloMeses) || 3));
    const proximaData = adicionarMesesISO(dataBaseISO || hojeISO, meses);

    const { data: existente } = await supabase
      .from('manutencoes_preventivas')
      .select('id')
      .eq('empresa_id', empresaId)
      .eq('cliente_id', clienteId)
      .eq('data_prevista', proximaData)
      .eq('status', 'pendente')
      .maybeSingle();

    if (existente) {
      return proximaData;
    }

    const { error } = await supabase.from('manutencoes_preventivas').insert({
      empresa_id: empresaId,
      contrato_id: null,
      servico_origem_id: servicoId,
      data_prevista: proximaData,
      data_conclusao: null,
      intervalo_meses: meses,
      status: 'pendente',
      observacoes: `Próxima limpeza/manutenção gerada automaticamente (+${meses} ${
        meses === 1 ? 'mês' : 'meses'
      }) a partir do serviço (${tipoServico}).`,
    });

    if (error) {
      throw error;
    }

    return proximaData;
  }

  function abrirModalNovoCliente() {
    setClienteEditandoId(null);
    setFormCliente({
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

  function abrirModalEditarCliente(cliente: Cliente) {
    const primeiroAparelho = cliente.aparelhos_info?.[0];
    setClienteEditandoId(cliente.id);
    setFormCliente({
      nome: cliente.nome || '',
      telefone_whatsapp: cliente.telefone_whatsapp || '',
      observacoes: cliente.observacoes || '',
      marca_aparelho: primeiroAparelho?.marca || '',
      modelo_aparelho: primeiroAparelho?.modelo || '',
      btus_aparelho: primeiroAparelho?.btus || '12.000 BTUs',
      ambiente_aparelho: primeiroAparelho?.ambiente || 'Sala',
      cep: cliente.cep || '',
      rua: cliente.rua || '',
      numero: cliente.numero || '',
      complemento_referencia: cliente.complemento_referencia || '',
      bairro: cliente.bairro || '',
      cidade: cliente.cidade || 'Goiânia',
      estado: cliente.estado || 'GO',
      latitude: cliente.latitude,
      longitude: cliente.longitude,
    });
    setModalCliente(true);
  }

  async function salvarCliente(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa?.id) return;
    setSalvando(true);

    try {
      const aparelhos_info = formCliente.marca_aparelho.trim()
        ? [
            {
              marca: formCliente.marca_aparelho.trim(),
              modelo: formCliente.modelo_aparelho.trim() || undefined,
              btus: formCliente.btus_aparelho.trim() || '12.000 BTUs',
              ambiente: formCliente.ambiente_aparelho.trim() || 'Sala',
            },
          ]
        : [];

      const payload = {
        empresa_id: empresa.id,
        nome: formCliente.nome.trim(),
        telefone_whatsapp: formCliente.telefone_whatsapp.trim(),
        observacoes: formCliente.observacoes.trim() || null,
        aparelhos_info,
        cep: formCliente.cep.trim() || null,
        rua: formCliente.rua.trim(),
        numero: formCliente.numero.trim(),
        complemento_referencia: formCliente.complemento_referencia.trim() || null,
        bairro: formCliente.bairro.trim(),
        cidade: formCliente.cidade.trim() || 'Goiânia',
        estado: formCliente.estado.trim() || 'GO',
        latitude: formCliente.latitude,
        longitude: formCliente.longitude,
      };

      if (clienteEditandoId) {
        const { error } = await supabase
          .from('clientes')
          .update(payload)
          .eq('id', clienteEditandoId)
          .eq('empresa_id', empresa.id);
        if (error) throw error;
        mostrarFeedback('ok', 'Cliente atualizado com sucesso.');
      } else {
        const { error } = await supabase.from('clientes').insert(payload);
        if (error) throw error;
        mostrarFeedback('ok', 'Cliente cadastrado com sucesso.');
      }

      setModalCliente(false);
      setClienteEditandoId(null);
      await carregarDadosOperacionais(empresa.id);
    } catch (err: any) {
      mostrarFeedback('erro', err?.message || 'Erro ao salvar cliente.');
    } finally {
      setSalvando(false);
    }
  }

  function abrirModalNovoServico(clientePreSelecionadoId?: string) {
    const tipoInicial = tiposServicoDisponiveis[0] || 'Limpeza';
    setServicoEditandoId(null);
    setFormServico({
      cliente_id: clientePreSelecionadoId || clientes[0]?.id || '',
      tecnico_id: usuario?.id || tecnicos[0]?.id || '',
      data_agendamento: dataFiltroAgenda || hojeISO,
      hora_agendamento: '09:00',
      tipo_servico: tipoInicial,
      descricao: '',
      valor: obterValorPadraoTipo(tipoInicial),
      intervalo_meses: '3',
    });
    setModalServico(true);
  }

  function abrirModalEditarServico(servico: Servico) {
    setServicoEditandoId(servico.id);
    setFormServico({
      cliente_id: servico.cliente_id,
      tecnico_id: servico.tecnico_id || '',
      data_agendamento: servico.data_agendamento,
      hora_agendamento: servico.hora_agendamento || '09:00',
      tipo_servico: servico.tipo_servico,
      descricao: servico.descricao || '',
      valor: Number(servico.valor || 0).toFixed(2),
      intervalo_meses: String((servico as any).intervalo_meses || 3),
    });
    setModalServico(true);
  }

  async function salvarServico(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa?.id || !formServico.cliente_id) return;
    setSalvando(true);

    try {
      const valorNumerico = parseFloat(String(formServico.valor).replace(',', '.')) || 0;
      const mesesIntervalo = Math.max(
        1,
        Math.min(60, parseInt(formServico.intervalo_meses, 10) || 3)
      );

      const payload = {
        empresa_id: empresa.id,
        cliente_id: formServico.cliente_id,
        tecnico_id: formServico.tecnico_id || null,
        data_agendamento: formServico.data_agendamento,
        hora_agendamento: formServico.hora_agendamento,
        tipo_servico: formServico.tipo_servico,
        descricao: formServico.descricao.trim() || null,
        valor: valorNumerico,
      };

      let servicoSalvoId = servicoEditandoId;

      if (servicoEditandoId) {
        const { error } = await supabase
          .from('servicos')
          .update(payload)
          .eq('id', servicoEditandoId)
          .eq('empresa_id', empresa.id);
        if (error) throw error;
      } else {
        const { data: criado, error } = await supabase
          .from('servicos')
          .insert({
            ...payload,
            feito: false,
            concluido_em: null,
          })
          .select('id')
          .single();
        if (error || !criado) throw error || new Error('Falha ao criar serviço.');
        servicoSalvoId = criado.id;
      }

      let proximaDataLimpeza: string | null = null;
      if (servicoSalvoId) {
        proximaDataLimpeza = await registrarProximaPreventivaDeServico({
          empresaId: empresa.id,
          clienteId: formServico.cliente_id,
          servicoId: servicoSalvoId,
          dataBaseISO: formServico.data_agendamento,
          tipoServico: formServico.tipo_servico,
          intervaloMeses: mesesIntervalo,
        });
      }

      setModalServico(false);
      setServicoEditandoId(null);

      if (proximaDataLimpeza) {
        mostrarFeedback(
          'ok',
          `Serviço salvo! Próxima limpeza em ${mesesIntervalo} ${
            mesesIntervalo === 1 ? 'mês' : 'meses'
          } (${formatarDataBR(proximaDataLimpeza)}).`
        );
      } else {
        mostrarFeedback(
          'ok',
          servicoEditandoId ? 'Serviço atualizado com sucesso.' : 'Serviço agendado com sucesso.'
        );
      }

      await carregarDadosOperacionais(empresa.id);
    } catch (err: any) {
      mostrarFeedback('erro', err?.message || 'Erro ao salvar serviço.');
    } finally {
      setSalvando(false);
    }
  }

  async function alternarStatusServico(servico: Servico) {
    if (!empresa?.id) return;
    const novoEstado = !servico.feito;

    const { error } = await supabase
      .from('servicos')
      .update({
        feito: novoEstado,
        concluido_em: novoEstado ? new Date().toISOString() : null,
      })
      .eq('id', servico.id)
      .eq('empresa_id', empresa.id);

    if (error) {
      mostrarFeedback('erro', 'Não foi possível alterar o status do serviço.');
      return;
    }

    if (novoEstado && ehServicoDeLimpezaOuManutencao(servico.tipo_servico)) {
      try {
        const mesesIntervalo = Math.max(
          1,
          Math.min(60, Number((servico as any).intervalo_meses || formServico.intervalo_meses || 3))
        );
        const proximaData = await registrarProximaPreventivaDeServico({
          empresaId: empresa.id,
          clienteId: servico.cliente_id,
          servicoId: servico.id,
          dataBaseISO: hojeISO,
          tipoServico: servico.tipo_servico,
          intervaloMeses: mesesIntervalo,
        });
        if (proximaData) {
          mostrarFeedback(
            'ok',
            `Serviço concluído! Próxima limpeza em ${mesesIntervalo} ${
              mesesIntervalo === 1 ? 'mês' : 'meses'
            } (${formatarDataBR(proximaData)}).`
          );
        }
      } catch (err: any) {
        mostrarFeedback('erro', err?.message || 'Erro ao gerar próxima limpeza preventiva.');
      }
    }

    await carregarDadosOperacionais(empresa.id);
  }

  function abrirModalNovoContrato() {
    const clientePadrao = clientes[0]?.id || '';
    const inicioPadrao = hojeISO;
    const periodicidadePadrao: PeriodicidadeContrato = 'trimestral';
    setFormContrato({
      cliente_id: clientePadrao,
      periodicidade: periodicidadePadrao,
      data_inicio: inicioPadrao,
      data_renovacao: calcularProximaData(inicioPadrao, 'anual'),
      proxima_execucao: calcularProximaData(inicioPadrao, periodicidadePadrao),
      valor_recorrente: '350.00',
      dias_antecedencia_alerta: '3',
      status: 'ativo',
      observacoes: '',
    });
    setModalContrato(true);
  }

  function atualizarCampoContrato(campo: keyof typeof formContrato, valor: string) {
    setFormContrato((prev) => {
      const atualizado = { ...prev, [campo]: valor };
      if (campo === 'data_inicio' || campo === 'periodicidade') {
        const base = campo === 'data_inicio' ? valor : atualizado.data_inicio;
        const per = (campo === 'periodicidade'
          ? valor
          : atualizado.periodicidade) as PeriodicidadeContrato;
        atualizado.proxima_execucao = calcularProximaData(base, per);
      }
      return atualizado;
    });
  }

  async function salvarContrato(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa?.id || !formContrato.cliente_id) return;
    setSalvando(true);

    try {
      const valorRecorrente =
        parseFloat(String(formContrato.valor_recorrente).replace(',', '.')) || 0;
      const diasAntecedencia = Math.max(
        0,
        parseInt(formContrato.dias_antecedencia_alerta, 10) || 0
      );

      const { data: contratoCriado, error: erroContrato } = await supabase
        .from('contratos')
        .insert({
          empresa_id: empresa.id,
          cliente_id: formContrato.cliente_id,
          periodicidade: formContrato.periodicidade,
          data_inicio: formContrato.data_inicio,
          data_renovacao: formContrato.data_renovacao,
          proxima_execucao: formContrato.proxima_execucao,
          valor_recorrente: valorRecorrente,
          dias_antecedencia_alerta: diasAntecedencia,
          status: formContrato.status,
          observacoes: formContrato.observacoes.trim() || null,
        })
        .select('*')
        .single();

      if (erroContrato || !contratoCriado) {
        throw erroContrato || new Error('Falha ao criar contrato.');
      }

      const mesesCiclo = periodicidadeParaMeses(contratoCriado.periodicidade);

      const { error: erroPreventiva } = await supabase.from('manutencoes_preventivas').insert({
        empresa_id: empresa.id,
        contrato_id: contratoCriado.id,
        cliente_id: contratoCriado.cliente_id,
        data_prevista: contratoCriado.proxima_execucao,
        data_conclusao: null,
        intervalo_meses: mesesCiclo,
        status: 'pendente',
        observacoes: `Ciclo ${contratoCriado.periodicidade} gerado automaticamente pelo contrato.`,
      });

      if (erroPreventiva) throw erroPreventiva;

      setModalContrato(false);
      mostrarFeedback(
        'ok',
        `Contrato salvo! Próxima manutenção prevista para ${formatarDataBR(
          contratoCriado.proxima_execucao
        )}.`
      );
      await carregarDadosOperacionais(empresa.id);
    } catch (err: any) {
      mostrarFeedback('erro', err?.message || 'Erro ao salvar contrato.');
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarExclusaoContrato() {
    if (!empresa?.id || !contratoParaExcluir) return;
    setSalvando(true);

    try {
      const { error } = await supabase
        .from('contratos')
        .delete()
        .eq('id', contratoParaExcluir.id)
        .eq('empresa_id', empresa.id);

      if (error) throw error;

      setContratoParaExcluir(null);
      mostrarFeedback('ok', 'Contrato removido com sucesso.');
      await carregarDadosOperacionais(empresa.id);
    } catch (err: any) {
      mostrarFeedback('erro', err?.message || 'Erro ao excluir contrato.');
    } finally {
      setSalvando(false);
    }
  }

  async function atualizarConfiguracaoPreventiva(
    item: ManutencaoPreventiva,
    novoIntervaloMeses: number,
    novaDataPrevista: string
  ) {
    if (!empresa?.id) return;
    const meses = Math.max(1, Math.min(60, Number(novoIntervaloMeses) || 3));
    const dataLimpa = novaDataPrevista || item.data_prevista;

    setIntervaloPorPreventiva((prev) => ({ ...prev, [item.id]: meses }));
    setDataPrevistaPorPreventiva((prev) => ({ ...prev, [item.id]: dataLimpa }));

    const { error } = await supabase
      .from('manutencoes_preventivas')
      .update({
        intervalo_meses: meses,
        data_prevista: dataLimpa,
      })
      .eq('id', item.id)
      .eq('empresa_id', empresa.id);

    if (error) {
      mostrarFeedback('erro', error.message || 'Erro ao atualizar prazo da preventiva.');
      return;
    }

    mostrarFeedback(
      'ok',
      `Prazo atualizado: próxima em ${formatarDataBR(dataLimpa)} (intervalo de ${meses} ${
        meses === 1 ? 'mês' : 'meses'
      }).`
    );
    await carregarDadosOperacionais(empresa.id);
  }

  async function concluirPreventivaEAgendarProxima(item: ManutencaoPreventiva) {
    if (!empresa?.id) return;
    setSalvando(true);

    try {
      const mesesContrato = item.contratos?.periodicidade
        ? periodicidadeParaMeses(item.contratos.periodicidade)
        : 3;
      const mesesEscolhidos = Math.max(
        1,
        Math.min(
          60,
          Number(intervaloPorPreventiva[item.id] ?? (item as any).intervalo_meses ?? mesesContrato) ||
            3
        )
      );

      const proximaData = adicionarMesesISO(hojeISO, mesesEscolhidos);

      const { error: erroUpdate } = await supabase
        .from('manutencoes_preventivas')
        .update({
          status: 'realizada',
          data_conclusao: hojeISO,
          intervalo_meses: mesesEscolhidos,
        })
        .eq('id', item.id)
        .eq('empresa_id', empresa.id);

      if (erroUpdate) throw erroUpdate;

      if (item.contrato_id) {
        await supabase
          .from('contratos')
          .update({
            proxima_execucao: proximaData,
            atualizado_em: new Date().toISOString(),
          })
          .eq('id', item.contrato_id)
          .eq('empresa_id', empresa.id);
      }

      const { error: erroInsert } = await supabase.from('manutencoes_preventivas').insert({
        empresa_id: empresa.id,
        contrato_id: item.contrato_id || null,
        cliente_id: item.cliente_id,
        data_prevista: proximaData,
        data_conclusao: null,
        intervalo_meses: mesesEscolhidos,
        status: 'pendente',
        observacoes: `Próxima manutenção agendada para daqui a ${mesesEscolhidos} ${
          mesesEscolhidos === 1 ? 'mês' : 'meses'
        } após conclusão em ${formatarDataBR(hojeISO)}.`,
      });

      if (erroInsert) throw erroInsert;

      mostrarFeedback(
        'ok',
        `Concluída! Próxima em ${mesesEscolhidos} ${
          mesesEscolhidos === 1 ? 'mês' : 'meses'
        } (${formatarDataBR(proximaData)}).`
      );
      await carregarDadosOperacionais(empresa.id);
    } catch (err: any) {
      mostrarFeedback('erro', err?.message || 'Erro ao concluir manutenção preventiva.');
    } finally {
      setSalvando(false);
    }
  }

  async function dispararWhatsAppPreventiva(item: ManutencaoPreventiva) {
    if (!empresa?.id) return;
    setDisparandoWhatsAppId(item.id);

    try {
      const dataAlvo = dataPrevistaPorPreventiva[item.id] || item.data_prevista;
      const { data, error } = await supabase.functions.invoke('disparar-preventivas-whatsapp', {
        body: { manutencao_id: item.id },
      });

      if (error) {
        const clienteNome = item.clientes?.nome || 'Cliente';
        const telefone = normalizarTelefoneWhatsApp(item.clientes?.telefone_whatsapp);
        const mensagem =
          `Olá ${clienteNome}! Aqui é da *${empresa.nome}*. ` +
          `Está chegando a data da sua *próxima limpeza / manutenção preventiva*, prevista para *${formatarDataBR(
            dataAlvo
          )}*. ` +
          `Vamos marcar para fazer a limpeza? Qual melhor dia e horário para você?`;

        await supabase.from('logs_whatsapp_preventiva').upsert(
          {
            empresa_id: empresa.id,
            manutencao_id: item.id,
            cliente_id: item.cliente_id,
            telefone_destino: telefone || 'sem_numero',
            ciclo_referencia: dataAlvo,
            mensagem,
            status_envio: telefone ? 'enviado' : 'falhou',
            provider_message_id: telefone ? `local_${Date.now()}` : null,
            erro_detalhe: telefone ? null : 'Cliente sem telefone WhatsApp válido',
            enviado_em: telefone ? new Date().toISOString() : null,
          },
          { onConflict: 'manutencao_id,ciclo_referencia' }
        );

        if (telefone) {
          window.open(gerarLinkWhatsApp(telefone, mensagem), '_blank', 'noopener,noreferrer');
          mostrarFeedback('ok', 'Alerta registrado e WhatsApp aberto para envio.');
        } else {
          mostrarFeedback('erro', 'Cliente sem telefone WhatsApp cadastrado.');
        }
      } else {
        const resItem = Array.isArray(data?.resultados) ? data.resultados[0] : null;
        if (resItem?.status === 'falhou') {
          mostrarFeedback('erro', `Falha no envio WhatsApp: ${resItem?.detalhe || ''}`);
        } else {
          mostrarFeedback('ok', 'Automação WhatsApp executada e log atualizado.');
        }
      }

      await carregarDadosOperacionais(empresa.id);
    } finally {
      setDisparandoWhatsAppId(null);
    }
  }

  const servicosFiltradosAgenda = useMemo(() => {
    const termo = buscaServico.trim().toLowerCase();

    return servicos.filter((srv) => {
      if (filtroStatusAgenda === 'pendentes' && srv.feito) return false;
      if (filtroStatusAgenda === 'feitos' && !srv.feito) return false;

      if (termo) {
        const nomeCliente = (srv.clientes?.nome || '').toLowerCase();
        const tipo = (srv.tipo_servico || '').toLowerCase();
        const desc = (srv.descricao || '').toLowerCase();
        return nomeCliente.includes(termo) || tipo.includes(termo) || desc.includes(termo);
      }

      return srv.data_agendamento === dataFiltroAgenda;
    });
  }, [servicos, dataFiltroAgenda, filtroStatusAgenda, buscaServico]);

  const servicosPeriodoFinanceiro = useMemo(() => {
    let inicio = hojeISO;
    let fim = hojeISO;

    if (filtroPeriodo === 'hoje') {
      inicio = hojeISO;
      fim = hojeISO;
    } else if (filtroPeriodo === 'semana') {
      inicio = deslocarDiasISO(hojeISO, -6);
      fim = hojeISO;
    } else if (filtroPeriodo === 'mes') {
      const agora = new Date();
      const ano = agora.getFullYear();
      const mes = String(agora.getMonth() + 1).padStart(2, '0');
      inicio = `${ano}-${mes}-01`;
      fim = `${ano}-${mes}-31`;
    } else if (filtroPeriodo === 'personalizado') {
      inicio = dataInicioCustom;
      fim = dataFimCustom;
    }

    return servicos.filter((s) => s.data_agendamento >= inicio && s.data_agendamento <= fim);
  }, [servicos, filtroPeriodo, dataInicioCustom, dataFimCustom, hojeISO]);

  const resumoFinanceiro = useMemo(() => {
    const realizado = servicosPeriodoFinanceiro
      .filter((s) => s.feito)
      .reduce((acc, s) => acc + Number(s.valor || 0), 0);
    const previsto = servicosPeriodoFinanceiro
      .filter((s) => !s.feito)
      .reduce((acc, s) => acc + Number(s.valor || 0), 0);

    return {
      realizado,
      previsto,
      total: realizado + previsto,
    };
  }, [servicosPeriodoFinanceiro]);

  const preventivasPendentes = useMemo(
    () => preventivas.filter((p) => p.status === 'pendente'),
    [preventivas]
  );

  const preventivasAtrasadas = useMemo(
    () => preventivasPendentes.filter((p) => p.data_prevista < hojeISO),
    [preventivasPendentes, hojeISO]
  );

  const preventivasHoje = useMemo(
    () => preventivasPendentes.filter((p) => p.data_prevista === hojeISO),
    [preventivasPendentes, hojeISO]
  );

  const preventivasProximas = useMemo(
    () => preventivasPendentes.filter((p) => p.data_prevista > hojeISO),
    [preventivasPendentes, hojeISO]
  );

  function obterUltimoLogPreventiva(manutencaoId: string): LogWhatsAppPreventiva | undefined {
    return logsWhatsApp.find((l) => l.manutencao_id === manutencaoId);
  }

  const classesBase = temaEscuro
    ? 'min-h-screen bg-slate-950 text-slate-100'
    : 'min-h-screen bg-slate-50 text-slate-900';

  const classeCard = temaEscuro
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';

  const classeInput = temaEscuro
    ? 'min-w-0 w-full box-border rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-slate-100 focus:outline-none'
    : 'min-w-0 w-full box-border rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none';

  if (carregando && !usuario) {
    return (
      <div className={`${classesBase} flex items-center justify-center p-6`}>
        <div className="flex flex-col items-center gap-3 text-center">
          <MarcaEmpresa
            empresa={empresa}
            config={config}
            size={48}
            subtitle={config?.subtitulo_app || 'ClimaControl'}
          />
          <p className="text-sm font-medium opacity-75">Carregando operação...</p>
        </div>
      </div>
    );
  }

  if (!usuario || !empresa) {
    return (
      <div className={`${classesBase} flex flex-col justify-center p-4 sm:p-6`}>
        <div className={`mx-auto w-full max-w-md rounded-2xl border p-6 shadow-sm ${classeCard}`}>
          <div className="mb-6 flex items-start justify-between gap-2">
            <MarcaEmpresa
              empresa={empresa}
              config={config}
              size={48}
              subtitle={config?.subtitulo_app || 'Operação & Manutenção HVAC'}
            />
            <button
              type="button"
              onClick={() => setTemaEscuro((v) => !v)}
              className="shrink-0 rounded-xl border border-slate-300/60 p-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              aria-label="Alternar tema"
            >
              {temaEscuro ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <form onSubmit={handleLoginMobile} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide opacity-80">
                E-mail
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com.br"
                className={classeInput}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide opacity-80">
                Senha
              </label>
              <input
                type="password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="••••••••"
                className={classeInput}
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium opacity-85">
              <input
                type="checkbox"
                checked={manterConectado}
                onChange={(e) => setManterConectado(e.target.checked)}
                style={{ accentColor: corPrimaria }}
                className="h-4 w-4 rounded border-slate-300"
              />
              Manter conectado
            </label>

            {erroAuth && (
              <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                {erroAuth}
              </div>
            )}

            <button
              type="submit"
              disabled={carregando}
              style={{ backgroundColor: corPrimaria }}
              className="w-full rounded-xl px-4 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
            >
              {carregando ? 'Entrando...' : 'Entrar'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const titulosAba: Record<AbaMobile, string> = {
    agenda: 'Agenda de Serviços',
    clientes: 'Clientes',
    contratos: 'Contratos',
    preventiva: 'Manutenção Preventiva',
    financeiro: 'Financeiro',
    equipe: 'Equipe & Funcionários',
  };

  return (
    <div className={`${classesBase} w-full max-w-full overflow-x-hidden pb-24`}>
      <div
        className={`sticky top-0 z-20 border-b px-4 py-3 backdrop-blur-sm ${
          temaEscuro ? 'border-slate-800 bg-slate-950/90' : 'border-slate-200 bg-white/90'
        }`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="shrink-0">
              <MarcaEmpresa empresa={empresa} config={config} size={38} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold">{titulosAba[aba]}</h1>
              <p className="truncate text-xs opacity-65">
                {empresa.nome} • {usuario.nome} ({usuario.perfil})
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setTemaEscuro((v) => !v)}
              className="rounded-xl border border-slate-300/70 p-2 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              aria-label="Alternar tema"
            >
              {temaEscuro ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-xl border border-slate-300/70 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </div>

      {feedbackBanner && (
        <div className="mx-auto mt-3 max-w-5xl px-4">
          <div
            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              feedbackBanner.tipo === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200'
            }`}
          >
            <span>{feedbackBanner.texto}</span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="ml-2 opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl space-y-4 px-4 pt-4">
        {aba === 'agenda' && (
          <section className="space-y-4">
            <div className={`w-full max-w-full overflow-hidden rounded-2xl border p-3.5 ${classeCard}`}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold opacity-75">Data</label>
                  <input
                    type="date"
                    value={dataFiltroAgenda}
                    onChange={(e) => setDataFiltroAgenda(e.target.value)}
                    className={classeInput}
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold opacity-75">
                    Buscar cliente ou serviço
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={buscaServico}
                      onChange={(e) => setBuscaServico(e.target.value)}
                      placeholder="Ex.: Gustavo, Limpeza..."
                      className={`${classeInput} pr-9`}
                    />
                    <Search className="pointer-events-none absolute right-3 top-3 h-4 w-4 opacity-50" />
                  </div>
                </div>

                <div className="flex min-w-0 items-end">
                  <button
                    type="button"
                    onClick={() => abrirModalNovoServico()}
                    style={{ backgroundColor: corPrimaria }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
                  >
                    <Plus className="h-4 w-4" />
                    Novo Serviço
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {(['todos', 'pendentes', 'feitos'] as FiltroStatusAgenda[]).map((st) => {
                  const ativo = filtroStatusAgenda === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFiltroStatusAgenda(st)}
                      style={ativo ? { backgroundColor: corPrimaria } : undefined}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                        ativo
                          ? 'text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            {servicosFiltradosAgenda.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center ${classeCard}`}>
                <Wrench className="mx-auto mb-2 h-8 w-8 opacity-40" />
                <p className="text-sm font-semibold">Nenhum serviço encontrado</p>
                <p className="mt-1 text-xs opacity-65">
                  Altere a data, limpe a busca ou cadastre um novo serviço.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {servicosFiltradosAgenda.map((srv) => {
                  const linkZap = gerarLinkWhatsApp(srv.clientes?.telefone_whatsapp);
                  return (
                    <div
                      key={srv.id}
                      className={`w-full max-w-full overflow-hidden rounded-2xl border p-4 ${classeCard}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => alternarStatusServico(srv)}
                          className="flex min-w-0 items-start gap-3 text-left"
                        >
                          {srv.feito ? (
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                          ) : (
                            <Circle
                              style={{ color: corPrimaria }}
                              className="mt-0.5 h-5 w-5 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold opacity-75">
                              <span className="flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5" />
                                {srv.hora_agendamento}
                              </span>
                              <span>•</span>
                              <span>{formatarDataBR(srv.data_agendamento)}</span>
                              <span>•</span>
                              <span
                                style={{ color: corPrimaria }}
                                className="rounded-md bg-slate-100 px-2 py-0.5 dark:bg-slate-800"
                              >
                                {srv.tipo_servico}
                              </span>
                            </div>
                            <h3
                              className={`mt-1 truncate text-base font-bold ${
                                srv.feito ? 'line-through opacity-60' : ''
                              }`}
                            >
                              {srv.clientes?.nome || 'Cliente'}
                            </h3>
                            {srv.descricao && (
                              <p className="mt-1 text-xs opacity-75">{srv.descricao}</p>
                            )}
                          </div>
                        </button>

                        <div className="flex shrink-0 flex-col items-end gap-2">
                          <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                            {formatarMoeda(srv.valor)}
                          </span>
                          <button
                            type="button"
                            onClick={() => abrirModalEditarServico(srv)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300/80 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Editar
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-xs dark:border-slate-800">
                        <span className="truncate opacity-70">
                          {srv.clientes?.rua}, {srv.clientes?.numero} - {srv.clientes?.bairro}
                        </span>
                        {linkZap && (
                          <a
                            href={linkZap}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-700"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {aba === 'clientes' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold opacity-75">
                {clientes.length} cliente(s) cadastrado(s)
              </p>
              <button
                type="button"
                onClick={abrirModalNovoCliente}
                style={{ backgroundColor: corPrimaria }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
              >
                <Plus className="h-4 w-4" />
                Novo Cliente
              </button>
            </div>

            {clientes.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center ${classeCard}`}>
                <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />
                <p className="text-sm font-semibold">Nenhum cliente cadastrado</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {clientes.map((cli) => {
                  const nav = gerarLinksNavegacao(cli);
                  const zapUrl = gerarLinkWhatsApp(
                    cli.telefone_whatsapp,
                    `Olá ${cli.nome}, tudo bem?`
                  );
                  return (
                    <div
                      key={cli.id}
                      className={`w-full max-w-full overflow-hidden rounded-2xl border p-4 ${classeCard}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-bold">{cli.nome}</h3>
                          <p className="mt-0.5 flex items-center gap-1 text-xs opacity-75">
                            <Phone className="h-3.5 w-3.5" />
                            {cli.telefone_whatsapp || 'Sem telefone'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => abrirModalEditarCliente(cli)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300/80 px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </button>
                      </div>

                      <p className="mt-2 flex items-start gap-1.5 text-xs opacity-80">
                        <MapPin
                          style={{ color: corPrimaria }}
                          className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        />
                        <span>
                          {cli.rua}, {cli.numero} - {cli.bairro}, {cli.cidade}/{cli.estado}
                        </span>
                      </p>

                      {cli.observacoes && (
                        <p className="mt-2 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs opacity-80 dark:bg-slate-800">
                          {cli.observacoes}
                        </p>
                      )}

                      <div className="mt-3 flex flex-wrap gap-2">
                        {zapUrl && (
                          <a
                            href={zapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>
                        )}
                        <a
                          href={nav.googleMaps}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300/80 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          Maps
                        </a>
                        <button
                          type="button"
                          onClick={() => abrirModalNovoServico(cli.id)}
                          style={{ color: corPrimaria }}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold hover:opacity-90 dark:bg-slate-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Agendar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {aba === 'contratos' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold">Contratos Recorrentes</h2>
                <p className="text-xs opacity-70">
                  Cálculo automático da próxima execução por periodicidade.
                </p>
              </div>
              <button
                type="button"
                onClick={abrirModalNovoContrato}
                style={{ backgroundColor: corPrimaria }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
              >
                <Plus className="h-4 w-4" />
                Novo Contrato
              </button>
            </div>

            {contratos.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center ${classeCard}`}>
                <FileText className="mx-auto mb-2 h-8 w-8 opacity-40" />
                <p className="text-sm font-semibold">Nenhum contrato cadastrado</p>
                <p className="mt-1 text-xs opacity-65">
                  Cadastre um contrato para gerar ciclos automáticos de manutenção preventiva.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {contratos.map((ctr) => {
                  const zapLink = gerarLinkWhatsApp(ctr.clientes?.telefone_whatsapp);
                  return (
                    <div
                      key={ctr.id}
                      className={`w-full max-w-full overflow-hidden rounded-2xl border p-4 ${classeCard}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold">
                              {ctr.clientes?.nome || 'Cliente'}
                            </h3>
                            <span
                              style={{ color: corPrimaria }}
                              className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize dark:bg-slate-800"
                            >
                              {ctr.periodicidade}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                                ctr.status === 'ativo'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : ctr.status === 'vencido'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {ctr.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs opacity-75">
                            WhatsApp: {ctr.clientes?.telefone_whatsapp || 'Não informado'} • Valor:{' '}
                            <strong>{formatarMoeda(ctr.valor_recorrente)}</strong>
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setContratoParaExcluir(ctr)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Excluir
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-slate-100/80 p-3 text-xs sm:grid-cols-3 dark:bg-slate-800/70">
                        <div>
                          <span className="block opacity-65">Início</span>
                          <strong className="font-semibold">
                            {formatarDataBR(ctr.data_inicio)}
                          </strong>
                        </div>
                        <div>
                          <span className="block opacity-65">Próxima Execução</span>
                          <strong style={{ color: corPrimaria }} className="font-semibold">
                            {formatarDataBR(ctr.proxima_execucao)}
                          </strong>
                        </div>
                        <div>
                          <span className="block opacity-65">Renovação do Contrato</span>
                          <strong className="font-semibold">
                            {formatarDataBR(ctr.data_renovacao)}
                          </strong>
                        </div>
                      </div>

                      {ctr.observacoes && (
                        <p className="mt-2 text-xs opacity-75">{ctr.observacoes}</p>
                      )}

                      {zapLink && (
                        <div className="mt-3 flex justify-end">
                          <a
                            href={zapLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Contatar Cliente
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {aba === 'preventiva' && (
          <section className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              <div className={`rounded-2xl border p-3 ${classeCard}`}>
                <span className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                  Atrasadas
                </span>
                <p className="mt-1 text-xl font-bold">{preventivasAtrasadas.length}</p>
              </div>
              <div className={`rounded-2xl border p-3 ${classeCard}`}>
                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  Para Hoje
                </span>
                <p className="mt-1 text-xl font-bold">{preventivasHoje.length}</p>
              </div>
              <div className={`rounded-2xl border p-3 ${classeCard}`}>
                <span style={{ color: corPrimaria }} className="text-[11px] font-semibold">
                  Próximas
                </span>
                <p className="mt-1 text-xl font-bold">{preventivasProximas.length}</p>
              </div>
            </div>

            {preventivasPendentes.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center ${classeCard}`}>
                <ShieldCheck className="mx-auto mb-2 h-8 w-8 text-emerald-500 opacity-75" />
                <p className="text-sm font-semibold">Nenhuma manutenção preventiva pendente</p>
                <p className="mt-1 text-xs opacity-65">
                  Serviços de limpeza ou manutenção e contratos geram automaticamente a próxima data
                  aqui.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {preventivasPendentes.map((item) => {
                  const atrasada = item.data_prevista < hojeISO;
                  const ehHoje = item.data_prevista === hojeISO;
                  const ultimoLog = obterUltimoLogPreventiva(item.id);
                  const periodicidade = item.contratos?.periodicidade || 'trimestral';
                  const mesesAtual =
                    intervaloPorPreventiva[item.id] ??
                    (item as any).intervalo_meses ??
                    periodicidadeParaMeses(periodicidade);
                  const dataPrevistaAtual = dataPrevistaPorPreventiva[item.id] || item.data_prevista;
                  const origemTexto = item.contrato_id
                    ? `Contrato (${periodicidade})`
                    : `Serviço avulso (${mesesAtual} ${mesesAtual === 1 ? 'mês' : 'meses'})`;

                  return (
                    <div
                      key={item.id}
                      className={`w-full max-w-full overflow-hidden rounded-2xl border p-4 ${classeCard}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                atrasada
                                  ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                                  : ehHoje
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {atrasada
                                ? 'Atrasada'
                                : ehHoje
                                ? 'Vence Hoje'
                                : `Próxima limpeza: ${formatarDataBR(dataPrevistaAtual)}`}
                            </span>
                            <span className="rounded-full bg-slate-500/15 px-2.5 py-0.5 text-xs font-semibold capitalize">
                              {origemTexto}
                            </span>
                          </div>

                          <h3 className="mt-1.5 text-base font-bold">
                            {item.clientes?.nome || 'Cliente'}
                          </h3>
                          <p className="text-xs opacity-75">
                            Data da próxima limpeza:{' '}
                            <strong>{formatarDataBR(dataPrevistaAtual)}</strong> • WhatsApp:{' '}
                            {item.clientes?.telefone_whatsapp || 'Sem número'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-xl bg-slate-100/80 p-3 text-xs sm:grid-cols-2 dark:bg-slate-800/70">
                        <div className="min-w-0">
                          <label className="mb-1 block font-semibold opacity-80">
                            Tempo para próxima (meses)
                          </label>
                          <div className="flex items-center gap-2">
                            <select
                              value={mesesAtual}
                              onChange={(e) => {
                                const novosMeses = Number(e.target.value);
                                const recalculada = adicionarMesesISO(hojeISO, novosMeses);
                                atualizarConfiguracaoPreventiva(item, novosMeses, recalculada);
                              }}
                              className={classeInput}
                            >
                              <option value={1}>1 mês</option>
                              <option value={2}>2 meses</option>
                              <option value={3}>3 meses</option>
                              <option value={4}>4 meses</option>
                              <option value={6}>6 meses</option>
                              <option value={12}>12 meses</option>
                            </select>
                          </div>
                        </div>

                        <div className="min-w-0">
                          <label className="mb-1 block font-semibold opacity-80">
                            Data da próxima limpeza
                          </label>
                          <input
                            type="date"
                            value={dataPrevistaAtual}
                            onChange={(e) =>
                              atualizarConfiguracaoPreventiva(item, mesesAtual, e.target.value)
                            }
                            className={classeInput}
                          />
                        </div>
                      </div>

                      <div className="mt-3 rounded-xl bg-slate-100/80 px-3 py-2 text-xs dark:bg-slate-800/70">
                        <span className="font-semibold">Automação WhatsApp: </span>
                        {ultimoLog ? (
                          <span
                            className={`font-semibold ${
                              ultimoLog.status_envio === 'enviado'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : ultimoLog.status_envio === 'falhou'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {ultimoLog.status_envio.toUpperCase()}
                            {ultimoLog.enviado_em
                              ? ` (${new Date(ultimoLog.enviado_em).toLocaleDateString('pt-BR')})`
                              : ''}
                          </span>
                        ) : (
                          <span className="opacity-70">Aguardando janela de disparo</span>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={salvando}
                          onClick={() => concluirPreventivaEAgendarProxima(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <Check className="h-4 w-4" />
                          Marcar como Realizada (+{mesesAtual}{' '}
                          {mesesAtual === 1 ? 'mês' : 'meses'})
                        </button>

                        <button
                          type="button"
                          disabled={disparandoWhatsAppId === item.id}
                          onClick={() => dispararWhatsAppPreventiva(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/80 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {disparandoWhatsAppId === item.id
                            ? 'Enviando...'
                            : 'Enviar Alerta WhatsApp'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {aba === 'financeiro' && (
          <section className="space-y-4">
            <div className={`w-full max-w-full overflow-hidden rounded-2xl border p-4 ${classeCard}`}>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide opacity-75">
                Período
              </label>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'hoje', label: 'Hoje' },
                    { id: 'semana', label: '7 dias' },
                    { id: 'mes', label: 'Este mês' },
                    { id: 'personalizado', label: 'Personalizado' },
                  ] as Array<{ id: FiltroPeriodo; label: string }>
                ).map((p) => {
                  const ativo = filtroPeriodo === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFiltroPeriodo(p.id)}
                      style={ativo ? { backgroundColor: corPrimaria } : undefined}
                      className={`min-w-0 truncate rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        ativo
                          ? 'text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              {filtroPeriodo === 'personalizado' && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className="mb-1 block text-xs font-semibold opacity-75">
                      Data inicial
                    </label>
                    <input
                      type="date"
                      value={dataInicioCustom}
                      onChange={(e) => setDataInicioCustom(e.target.value)}
                      className={classeInput}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="mb-1 block text-xs font-semibold opacity-75">
                      Data final
                    </label>
                    <input
                      type="date"
                      value={dataFimCustom}
                      onChange={(e) => setDataFimCustom(e.target.value)}
                      className={classeInput}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className={`rounded-2xl border p-4 ${classeCard}`}>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <TrendingUp className="h-4 w-4" />
                  Realizado
                </span>
                <p className="mt-1 text-xl font-bold">{formatarMoeda(resumoFinanceiro.realizado)}</p>
              </div>

              <div className={`rounded-2xl border p-4 ${classeCard}`}>
                <span
                  style={{ color: corPrimaria }}
                  className="flex items-center gap-1.5 text-xs font-semibold"
                >
                  <Clock className="h-4 w-4" />
                  Previsto
                </span>
                <p className="mt-1 text-xl font-bold">{formatarMoeda(resumoFinanceiro.previsto)}</p>
              </div>

              <div className={`rounded-2xl border p-4 ${classeCard}`}>
                <span className="flex items-center gap-1.5 text-xs font-semibold opacity-75">
                  <DollarSign className="h-4 w-4" />
                  Total do Período
                </span>
                <p className="mt-1 text-xl font-bold">{formatarMoeda(resumoFinanceiro.total)}</p>
              </div>
            </div>
          </section>
        )}

        {aba === 'equipe' && ehGestor && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold">Funcionários da Empresa</h2>
                <p className="text-xs opacity-70">
                  Cadastre gestores e técnicos vinculados a {empresa.nome}.
                </p>
              </div>
              <button
                type="button"
                onClick={abrirModalNovoFuncionario}
                style={{ backgroundColor: corPrimaria }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
              >
                <UserPlus className="h-4 w-4" />
                Novo Funcionário
              </button>
            </div>

            <div className="space-y-3">
              {funcionariosEmpresa.map((func) => (
                <div
                  key={func.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${classeCard}`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold">{func.nome}</h3>
                      <span
                        style={{ color: corPrimaria }}
                        className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize dark:bg-slate-800"
                      >
                        {func.perfil}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          func.ativo
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-500/15 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {func.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs opacity-75">
                      {func.email}
                      {func.telefone ? ` • ${func.telefone}` : ''}
                    </p>
                  </div>

                  {func.id !== usuario.id && (
                    <button
                      type="button"
                      onClick={() => alternarStatusFuncionario(func)}
                      className="rounded-xl border border-slate-300/80 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      {func.ativo ? 'Desativar' : 'Ativar'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <nav
        className={`fixed inset-x-0 bottom-0 z-20 border-t ${
          temaEscuro ? 'border-slate-800 bg-slate-950/95' : 'border-slate-200 bg-white/95'
        }`}
      >
        <div className={`mx-auto grid max-w-5xl ${ehGestor ? 'grid-cols-6' : 'grid-cols-5'}`}>
          <button
            type="button"
            onClick={() => setAba('agenda')}
            style={aba === 'agenda' ? { color: corPrimaria } : undefined}
            className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold ${
              aba === 'agenda' ? '' : 'opacity-65'
            }`}
          >
            <Calendar className="mb-0.5 h-4 w-4" />
            Agenda
          </button>

          <button
            type="button"
            onClick={() => setAba('clientes')}
            style={aba === 'clientes' ? { color: corPrimaria } : undefined}
            className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold ${
              aba === 'clientes' ? '' : 'opacity-65'
            }`}
          >
            <Users className="mb-0.5 h-4 w-4" />
            Clientes
          </button>

          <button
            type="button"
            onClick={() => setAba('contratos')}
            style={aba === 'contratos' ? { color: corPrimaria } : undefined}
            className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold ${
              aba === 'contratos' ? '' : 'opacity-65'
            }`}
          >
            <FileText className="mb-0.5 h-4 w-4" />
            Contratos
          </button>

          <button
            type="button"
            onClick={() => setAba('preventiva')}
            style={aba === 'preventiva' ? { color: corPrimaria } : undefined}
            className={`relative flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold ${
              aba === 'preventiva' ? '' : 'opacity-65'
            }`}
          >
            <ShieldCheck className="mb-0.5 h-4 w-4" />
            Preventiva
            {preventivasPendentes.length > 0 && (
              <span className="absolute right-2 top-1.5 rounded-full bg-red-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                {preventivasPendentes.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setAba('financeiro')}
            style={aba === 'financeiro' ? { color: corPrimaria } : undefined}
            className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold ${
              aba === 'financeiro' ? '' : 'opacity-65'
            }`}
          >
            <DollarSign className="mb-0.5 h-4 w-4" />
            Financeiro
          </button>

          {ehGestor && (
            <button
              type="button"
              onClick={() => setAba('equipe')}
              style={aba === 'equipe' ? { color: corPrimaria } : undefined}
              className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold ${
                aba === 'equipe' ? '' : 'opacity-65'
              }`}
            >
              <UserPlus className="mb-0.5 h-4 w-4" />
              Equipe
            </button>
          )}
        </div>
      </nav>

      {modalFuncionario && ehGestor && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div
            className={`max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-5 ${classeCard}`}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">Novo Funcionário</h2>
              <button
                type="button"
                onClick={() => setModalFuncionario(false)}
                className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={criarFuncionarioEmpresa} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={formFuncionario.nome}
                  onChange={(e) => setFormFuncionario({ ...formFuncionario, nome: e.target.value })}
                  className={classeInput}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">E-mail de Acesso *</label>
                <input
                  type="email"
                  required
                  value={formFuncionario.email}
                  onChange={(e) => setFormFuncionario({ ...formFuncionario, email: e.target.value })}
                  className={classeInput}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Senha Inicial *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={formFuncionario.senha}
                  onChange={(e) => setFormFuncionario({ ...formFuncionario, senha: e.target.value })}
                  placeholder="Mínimo 6 caracteres"
                  className={classeInput}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Perfil *</label>
                  <select
                    value={formFuncionario.perfil}
                    onChange={(e) =>
                      setFormFuncionario({
                        ...formFuncionario,
                        perfil: e.target.value as Extract<PerfilUsuario, 'gestor' | 'tecnico'>,
                      })
                    }
                    className={classeInput}
                  >
                    <option value="tecnico">Técnico</option>
                    <option value="gestor">Gestor</option>
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={formFuncionario.telefone}
                    onChange={(e) =>
                      setFormFuncionario({ ...formFuncionario, telefone: e.target.value })
                    }
                    placeholder="(62) 99999-9999"
                    className={classeInput}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalFuncionario(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  style={{ backgroundColor: corPrimaria }}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {salvando ? 'Salvando...' : 'Criar Funcionário'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalCliente && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div
            className={`max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-5 ${classeCard}`}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">
                {clienteEditandoId ? 'Editar Cliente' : 'Novo Cliente'}
              </h2>
              <button
                type="button"
                onClick={() => setModalCliente(false)}
                className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={salvarCliente} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Nome *</label>
                <input
                  type="text"
                  required
                  value={formCliente.nome}
                  onChange={(e) => setFormCliente({ ...formCliente, nome: e.target.value })}
                  className={classeInput}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">WhatsApp / Telefone *</label>
                <input
                  type="text"
                  required
                  value={formCliente.telefone_whatsapp}
                  onChange={(e) =>
                    setFormCliente({ ...formCliente, telefone_whatsapp: e.target.value })
                  }
                  placeholder="(62) 99999-9999"
                  className={classeInput}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold">Rua *</label>
                  <input
                    type="text"
                    required
                    value={formCliente.rua}
                    onChange={(e) => setFormCliente({ ...formCliente, rua: e.target.value })}
                    className={classeInput}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Número *</label>
                  <input
                    type="text"
                    required
                    value={formCliente.numero}
                    onChange={(e) => setFormCliente({ ...formCliente, numero: e.target.value })}
                    className={classeInput}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Bairro *</label>
                  <input
                    type="text"
                    required
                    value={formCliente.bairro}
                    onChange={(e) => setFormCliente({ ...formCliente, bairro: e.target.value })}
                    className={classeInput}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Cidade *</label>
                  <input
                    type="text"
                    required
                    value={formCliente.cidade}
                    onChange={(e) => setFormCliente({ ...formCliente, cidade: e.target.value })}
                    className={classeInput}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">UF *</label>
                  <input
                    type="text"
                    required
                    maxLength={2}
                    value={formCliente.estado}
                    onChange={(e) =>
                      setFormCliente({ ...formCliente, estado: e.target.value.toUpperCase() })
                    }
                    className={classeInput}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Observações</label>
                <textarea
                  rows={2}
                  value={formCliente.observacoes}
                  onChange={(e) => setFormCliente({ ...formCliente, observacoes: e.target.value })}
                  className={classeInput}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalCliente(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  style={{ backgroundColor: corPrimaria }}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {salvando ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalServico && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div
            className={`max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-5 ${classeCard}`}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">
                {servicoEditandoId ? 'Editar Serviço' : 'Novo Serviço'}
              </h2>
              <button
                type="button"
                onClick={() => setModalServico(false)}
                className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={salvarServico} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Cliente *</label>
                <select
                  required
                  value={formServico.cliente_id}
                  onChange={(e) =>
                    setFormServico({ ...formServico, cliente_id: e.target.value })
                  }
                  className={classeInput}
                >
                  <option value="">Selecione um cliente</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome} ({c.telefone_whatsapp})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Data *</label>
                  <input
                    type="date"
                    required
                    value={formServico.data_agendamento}
                    onChange={(e) =>
                      setFormServico({ ...formServico, data_agendamento: e.target.value })
                    }
                    className={classeInput}
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Horário *</label>
                  <input
                    type="time"
                    required
                    value={formServico.hora_agendamento}
                    onChange={(e) =>
                      setFormServico({ ...formServico, hora_agendamento: e.target.value })
                    }
                    className={classeInput}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Tipo de Serviço *</label>
                  <select
                    value={formServico.tipo_servico}
                    onChange={(e) => {
                      const novoTipo = e.target.value;
                      setFormServico((prev) => ({
                        ...prev,
                        tipo_servico: novoTipo,
                        valor: servicoEditandoId ? prev.valor : obterValorPadraoTipo(novoTipo),
                      }));
                    }}
                    className={classeInput}
                  >
                    {tiposServicoDisponiveis.map((tipo) => (
                      <option key={tipo} value={tipo}>
                        {tipo}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formServico.valor}
                    onChange={(e) => setFormServico({ ...formServico, valor: e.target.value })}
                    className={classeInput}
                  />
                </div>
              </div>

              {ehServicoDeLimpezaOuManutencao(formServico.tipo_servico) && (
                <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-100/80 p-3 sm:grid-cols-2 dark:bg-slate-800/70">
                  <div className="min-w-0">
                    <label className="mb-1 block text-xs font-semibold">
                      Tempo após manutenção para próxima (meses)
                    </label>
                    <select
                      value={formServico.intervalo_meses}
                      onChange={(e) =>
                        setFormServico({ ...formServico, intervalo_meses: e.target.value })
                      }
                      className={classeInput}
                    >
                      <option value="1">1 mês</option>
                      <option value="2">2 meses</option>
                      <option value="3">3 meses</option>
                      <option value="4">4 meses</option>
                      <option value="6">6 meses</option>
                      <option value="12">12 meses</option>
                    </select>
                  </div>
                  <div className="flex min-w-0 flex-col justify-center text-xs">
                    <span className="opacity-70">Próxima limpeza prevista:</span>
                    <strong style={{ color: corPrimaria }} className="mt-0.5 text-sm">
                      {formatarDataBR(
                        adicionarMesesISO(
                          formServico.data_agendamento,
                          Number(formServico.intervalo_meses) || 3
                        )
                      )}
                    </strong>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold">Descrição / Observação</label>
                <textarea
                  rows={2}
                  value={formServico.descricao}
                  onChange={(e) => setFormServico({ ...formServico, descricao: e.target.value })}
                  className={classeInput}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalServico(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  style={{ backgroundColor: corPrimaria }}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {salvando ? 'Salvando...' : 'Salvar Serviço'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalContrato && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div
            className={`max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border p-5 ${classeCard}`}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">Novo Contrato</h2>
              <button
                type="button"
                onClick={() => setModalContrato(false)}
                className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={salvarContrato} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Cliente *</label>
                <select
                  required
                  value={formContrato.cliente_id}
                  onChange={(e) => atualizarCampoContrato('cliente_id', e.target.value)}
                  className={classeInput}
                >
                  <option value="">Selecione um cliente</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome} • {c.telefone_whatsapp}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Periodicidade *</label>
                  <select
                    value={formContrato.periodicidade}
                    onChange={(e) => atualizarCampoContrato('periodicidade', e.target.value)}
                    className={classeInput}
                  >
                    <option value="mensal">Mensal</option>
                    <option value="trimestral">Trimestral</option>
                    <option value="semestral">Semestral</option>
                    <option value="anual">Anual</option>
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Status *</label>
                  <select
                    value={formContrato.status}
                    onChange={(e) =>
                      atualizarCampoContrato('status', e.target.value as StatusContrato)
                    }
                    className={classeInput}
                  >
                    <option value="ativo">Ativo</option>
                    <option value="vencido">Vencido</option>
                    <option value="encerrado">Encerrado</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Data de Início *</label>
                  <input
                    type="date"
                    required
                    value={formContrato.data_inicio}
                    onChange={(e) => atualizarCampoContrato('data_inicio', e.target.value)}
                    className={classeInput}
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Data de Renovação *</label>
                  <input
                    type="date"
                    required
                    value={formContrato.data_renovacao}
                    onChange={(e) => atualizarCampoContrato('data_renovacao', e.target.value)}
                    className={classeInput}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">
                    Próxima Execução (Automática)
                  </label>
                  <input
                    type="date"
                    required
                    value={formContrato.proxima_execucao}
                    onChange={(e) => atualizarCampoContrato('proxima_execucao', e.target.value)}
                    className={classeInput}
                  />
                </div>

                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-semibold">Valor Recorrente (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formContrato.valor_recorrente}
                    onChange={(e) =>
                      atualizarCampoContrato('valor_recorrente', e.target.value)
                    }
                    className={classeInput}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Observações</label>
                <textarea
                  rows={2}
                  value={formContrato.observacoes}
                  onChange={(e) => atualizarCampoContrato('observacoes', e.target.value)}
                  className={classeInput}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalContrato(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  style={{ backgroundColor: corPrimaria }}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {salvando ? 'Salvando...' : 'Criar Contrato'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {contratoParaExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className={`w-full max-w-sm rounded-2xl border p-5 ${classeCard}`}>
            <h3 className="text-base font-bold">Excluir Contrato?</h3>
            <p className="mt-2 text-xs opacity-75">
              Deseja realmente remover o contrato de{' '}
              <strong>{contratoParaExcluir.clientes?.nome || 'Cliente'}</strong>? Essa ação também
              removerá os ciclos preventivos vinculados.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setContratoParaExcluir(null)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold dark:border-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={salvando}
                onClick={confirmarExclusaoContrato}
                className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {salvando ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}