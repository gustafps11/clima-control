import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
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
  Edit3,
  Trash2,
  Bell,
  BellRing,
  Moon,
  Sun,
  MessageCircle,
  UserPlus,
  Save,
  X,
  AlertTriangle,
  Search,
} from 'lucide-react';
import { supabase, createEphemeralAuthClient } from '../../shared/supabaseClient';
import { ClimaControlLogo } from '../../shared/ClimaControlLogo';
import {
  Usuario,
  Empresa,
  ConfiguracaoAmbiente,
  Cliente,
  Servico,
} from '../../shared/types';

type AbaMobile = 'agenda' | 'clientes' | 'financeiro' | 'valores' | 'equipe';
type FiltroPeriodo = 'hoje' | 'semana' | 'mes' | 'personalizado';
type FiltroStatusAgenda = 'todos' | 'pendentes' | 'feitos';

interface ItemPrecoServico {
  ativo: boolean;
  valor_padrao: number;
}

type MapaPrecosServicos = Record<string, ItemPrecoServico>;

const PRECOS_INICIAIS_DEFAULT: MapaPrecosServicos = {
  Limpeza: { ativo: true, valor_padrao: 250 },
  Instalacao: { ativo: true, valor_padrao: 650 },
  Manutencao: { ativo: true, valor_padrao: 200 },
  'Recarga de Gas': { ativo: true, valor_padrao: 220 },
  Reparo: { ativo: true, valor_padrao: 180 },
};

function formatarMoeda(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function deslocarDiasISO(dataISO: string, delta: number): string {
  const dt = new Date(`${dataISO}T12:00:00`);
  dt.setDate(dt.getDate() + delta);
  return dt.toISOString().split('T')[0];
}

function gerarLinkWhatsApp(telefone: string, mensagem?: string): string {
  const apenasDigitos = (telefone || '').replace(/\D/g, '');
  if (!apenasDigitos) return '#';
  const numeroComDDI =
    apenasDigitos.startsWith('55') && apenasDigitos.length >= 12
      ? apenasDigitos
      : `55${apenasDigitos}`;
  const textoQuery = mensagem ? `?text=${encodeURIComponent(mensagem)}` : '';
  return `https://wa.me/${numeroComDDI}${textoQuery}`;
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
      cliente.link_maps ||
      `https://www.google.com/maps/search/?api=1&query=${queryCoord}`,
    waze: `https://waze.com/ul?q=${queryCoord}&navigate=yes`,
  };
}

function calcularMinutosAteServico(dataAgendamento: string, horaAgendamento: string): number | null {
  if (!dataAgendamento || !horaAgendamento) return null;
  const horaLimpa = horaAgendamento.slice(0, 5);
  const alvo = new Date(`${dataAgendamento}T${horaLimpa}:00`);
  if (Number.isNaN(alvo.getTime())) return null;
  const diffMs = alvo.getTime() - Date.now();
  return Math.round(diffMs / 60000);
}

function FundoFlocosNeve({ corFloco = '#BAE6FD' }: { corFloco?: string }) {
  const flocos = [
    { x: '6%', y: '14%', size: 20, opacity: 0.32 },
    { x: '18%', y: '72%', size: 16, opacity: 0.25 },
    { x: '34%', y: '22%', size: 24, opacity: 0.22 },
    { x: '52%', y: '66%', size: 18, opacity: 0.28 },
    { x: '68%', y: '18%', size: 22, opacity: 0.26 },
    { x: '84%', y: '58%', size: 18, opacity: 0.3 },
    { x: '93%', y: '24%', size: 15, opacity: 0.25 },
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
  // Tema Claro / Noturno
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('climacontrol_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('climacontrol_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignora erro de storage
    }
  }, [darkMode]);

  // Autenticação e Contexto
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [config, setConfig] = useState<ConfiguracaoAmbiente | null>(null);

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erroAuth, setErroAuth] = useState('');
  const [carregando, setCarregando] = useState(true);

  // Dados Operacionais
  const [aba, setAba] = useState<AbaMobile>('agenda');
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [tecnicos, setTecnicos] = useState<Usuario[]>([]);

  // Filtros e Busca
  const hojeISO = new Date().toISOString().split('T')[0];
  const [dataFiltroAgenda, setDataFiltroAgenda] = useState<string>(hojeISO);
  const [filtroStatusAgenda, setFiltroStatusAgenda] = useState<FiltroStatusAgenda>('todos');
  const [buscaServico, setBuscaServico] = useState<string>('');
  const [filtroPeriodo, setFiltroPeriodo] = useState<FiltroPeriodo>('mes');
  const [dataInicioCustom, setDataInicioCustom] = useState<string>(hojeISO);
  const [dataFimCustom, setDataFimCustom] = useState<string>(hojeISO);

  // Notificações e Alertas de Proximidade
  const [permissaoNotificacao, setPermissaoNotificacao] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [alertasProximidade, setAlertasProximidade] = useState<
    { id: string; titulo: string; detalhe: string; minutos: number }[]
  >([]);
  const idsNotificadosRef = useRef<Set<string>>(new Set());

  // Tabela de Valores / Serviços
  const [mapaPrecos, setMapaPrecos] = useState<MapaPrecosServicos>(PRECOS_INICIAIS_DEFAULT);
  const [novoTipoServicoNome, setNovoTipoServicoNome] = useState('');
  const [novoTipoServicoValor, setNovoTipoServicoValor] = useState('');
  const [salvandoValores, setSalvandoValores] = useState(false);

  // Modal Novo / Editar Cliente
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

  // Modal Novo / Editar Serviço
  const [modalServico, setModalServico] = useState(false);
  const [servicoEditandoId, setServicoEditandoId] = useState<string | null>(null);
  const [novoServico, setNovoServico] = useState({
    cliente_id: '',
    tecnico_id: '',
    data_agendamento: hojeISO,
    hora_agendamento: '09:00',
    tipo_servico: 'Limpeza',
    descricao: '',
    valor: '250.00',
  });

  // Gestão de Equipe (Gestor)
  const [novoFunc, setNovoFunc] = useState({
    nome: '',
    email: '',
    senha: '',
    telefone: '',
    perfil: 'tecnico' as 'tecnico' | 'gestor',
  });
  const [criandoFunc, setCriandoFunc] = useState(false);
  const [removendoUsuarioId, setRemovendoUsuarioId] = useState<string | null>(null);

  useEffect(() => {
    iniciarSessaoMobile();
  }, []);

  useEffect(() => {
    const raw = (config as any)?.precos_servicos_padrao as MapaPrecosServicos | undefined;
    if (raw && typeof raw === 'object' && Object.keys(raw).length > 0) {
      setMapaPrecos(raw);
    } else {
      setMapaPrecos(PRECOS_INICIAIS_DEFAULT);
    }
  }, [config]);

  // Realtime HTTPS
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
          table: 'configuracoes_ambiente',
          filter: `empresa_id=eq.${empresa.id}`,
        },
        (payload: RealtimePostgresChangesPayload<ConfiguracaoAmbiente>) => {
          setConfig(payload.new as ConfiguracaoAmbiente);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [empresa?.id]);

  // Monitoramento de Proximidade de Serviços + Disparo de Notificação Nativa
  useEffect(() => {
    if (!usuario || !empresa) return;

    function verificarServicosProximos() {
      const hojeAtual = new Date().toISOString().split('T')[0];
      const pendentesHoje = servicos.filter((s) => {
        if (s.feito) return false;
        if (s.data_agendamento !== hojeAtual) return false;
        if (usuario?.perfil === 'tecnico' && s.tecnico_id && s.tecnico_id !== usuario.id) {
          return false;
        }
        return true;
      });

      const proximos: { id: string; titulo: string; detalhe: string; minutos: number }[] = [];

      for (const srv of pendentesHoje) {
        const mins = calcularMinutosAteServico(srv.data_agendamento, srv.hora_agendamento);
        if (mins !== null && mins >= -15 && mins <= 90) {
          const nomeCli = srv.clientes?.nome || 'Cliente';
          const horaFmt = srv.hora_agendamento.slice(0, 5);
          const titulo =
            mins <= 0
              ? `Serviço em horário: ${srv.tipo_servico} (${horaFmt})`
              : `Serviço em ${mins} min: ${srv.tipo_servico} (${horaFmt})`;
          const detalhe = `${nomeCli} • ${srv.clientes?.bairro || 'Endereço cadastrado'}`;

          proximos.push({ id: srv.id, titulo, detalhe, minutos: mins });

          if (
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted' &&
            !idsNotificadosRef.current.has(srv.id)
          ) {
            idsNotificadosRef.current.add(srv.id);
            try {
              new Notification(`ClimaControl • ${titulo}`, {
                body: detalhe,
                tag: `servico-${srv.id}`,
              });
            } catch {
              // ignora em contextos sem suporte direto
            }
          }
        }
      }

      setAlertasProximidade(proximos);
    }

    verificarServicosProximos();
    const timer = setInterval(verificarServicosProximos, 30000);
    return () => clearInterval(timer);
  }, [servicos, usuario, empresa]);

  async function solicitarPermissaoNotificacao() {
    if (typeof Notification === 'undefined') {
      alert('Este navegador não suporta notificações nativas.');
      return;
    }
    const res = await Notification.requestPermission();
    setPermissaoNotificacao(res);
    if (res === 'granted') {
      try {
        new Notification('ClimaControl', {
          body: 'Alertas de proximidade de serviços ativados neste dispositivo!',
        });
      } catch {
        // ignora
      }
    }
  }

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
      setUsuario(null);
      return;
    }

    setUsuario(usr);
    setEmpresa(usr.empresas);

    const { data: cfg } = await supabase
      .from('configuracoes_ambiente')
      .select('*')
      .eq('empresa_id', usr.empresa_id)
      .single();

    if (cfg) setConfig(cfg);
    await carregarDadosOperacionais(usr.empresa_id);
  }

  async function carregarDadosOperacionais(empresaId: string) {
    const [resCli, resSrv, resTec] = await Promise.all([
      supabase
        .from('clientes')
        .select('*')
        .eq('empresa_id', empresaId)
        .order('nome', { ascending: true }),
      supabase
        .from('servicos')
        .select('*, clientes(*), tecnico:usuarios(id, nome)')
        .eq('empresa_id', empresaId)
        .order('data_agendamento', { ascending: true })
        .order('hora_agendamento', { ascending: true }),
      supabase
        .from('usuarios')
        .select('*')
        .eq('empresa_id', empresaId)
        .order('nome', { ascending: true }),
    ]);

    if (resCli.data) setClientes(resCli.data);
    if (resSrv.data) setServicos(resSrv.data);
    if (resTec.data) setTecnicos(resTec.data);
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
      setErroAuth('E-mail ou senha inválidos.');
      setCarregando(false);
      return;
    }

    await carregarContextoEmpresa(data.user.id);
    setCarregando(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setUsuario(null);
    setEmpresa(null);
    setConfig(null);
  }

  function capturarGPSAtual() {
    if (!navigator.geolocation) {
      alert('Geolocalização não suportada neste dispositivo.');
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
      () => {
        alert('Não foi possível obter a localização GPS. Verifique a permissão.');
      },
      { enableHighAccuracy: true }
    );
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
    const primeiroAp = cli.aparelhos_info?.[0];
    setClienteEditandoId(cli.id);
    setNovoCliente({
      nome: cli.nome || '',
      telefone_whatsapp: cli.telefone_whatsapp || '',
      observacoes: cli.observacoes || '',
      marca_aparelho: primeiroAp?.marca || '',
      modelo_aparelho: primeiroAp?.modelo || '',
      btus_aparelho: primeiroAp?.btus || '12.000 BTUs',
      ambiente_aparelho: primeiroAp?.ambiente || 'Sala',
      cep: cli.cep || '',
      rua: cli.rua || '',
      numero: cli.numero || '',
      complemento_referencia: cli.complemento_referencia || '',
      bairro: cli.bairro || '',
      cidade: cli.cidade || 'Goiânia',
      estado: cli.estado || 'GO',
      latitude: cli.latitude,
      longitude: cli.longitude,
    });
    setModalCliente(true);
  }

  async function salvarCliente(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa) return;

    const linkMaps =
      novoCliente.latitude && novoCliente.longitude
        ? `https://www.google.com/maps/search/?api=1&query=${novoCliente.latitude},${novoCliente.longitude}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${novoCliente.rua}, ${novoCliente.numero} - ${novoCliente.bairro}, ${novoCliente.cidade} - ${novoCliente.estado}`
          )}`;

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

    const { error } = clienteEditandoId
      ? await supabase.from('clientes').update(payload).eq('id', clienteEditandoId)
      : await supabase.from('clientes').insert(payload);

    if (error) {
      alert(`Erro ao salvar cliente: ${error.message}`);
      return;
    }

    setModalCliente(false);
    setClienteEditandoId(null);
    await carregarDadosOperacionais(empresa.id);
  }

  const tiposServicosDisponiveis = useMemo(() => {
    const entradas = Object.entries(mapaPrecos).filter(([, cfg]) => cfg?.ativo !== false);
    if (entradas.length === 0) {
      return Object.entries(PRECOS_INICIAIS_DEFAULT);
    }
    return entradas;
  }, [mapaPrecos]);

  function abrirModalNovoServico(clientePreSelecionado?: string) {
    const [primeiroTipo, primeiroCfg] = tiposServicosDisponiveis[0] || [
      'Limpeza',
      { ativo: true, valor_padrao: 250 },
    ];
    setServicoEditandoId(null);
    setNovoServico({
      cliente_id: clientePreSelecionado || clientes[0]?.id || '',
      tecnico_id: usuario?.id || tecnicos[0]?.id || '',
      data_agendamento: dataFiltroAgenda || hojeISO,
      hora_agendamento: '09:00',
      tipo_servico: primeiroTipo,
      descricao: '',
      valor: Number(primeiroCfg?.valor_padrao ?? 250).toFixed(2),
    });
    setModalServico(true);
  }

  function abrirModalEditarServico(srv: Servico) {
    setServicoEditandoId(srv.id);
    setNovoServico({
      cliente_id: srv.cliente_id,
      tecnico_id: srv.tecnico_id || '',
      data_agendamento: srv.data_agendamento,
      hora_agendamento: srv.hora_agendamento.slice(0, 5),
      tipo_servico: srv.tipo_servico,
      descricao: srv.descricao || '',
      valor: Number(srv.valor).toFixed(2),
    });
    setModalServico(true);
  }

  function handleChangeTipoServico(tipo: string) {
    const precoCfg = mapaPrecos[tipo];
    setNovoServico((prev) => ({
      ...prev,
      tipo_servico: tipo,
      valor:
        precoCfg && !servicoEditandoId
          ? Number(precoCfg.valor_padrao).toFixed(2)
          : prev.valor,
    }));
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
      descricao: novoServico.descricao || null,
      valor: parseFloat(novoServico.valor) || 0,
    };

    const { error } = servicoEditandoId
      ? await supabase.from('servicos').update(payload).eq('id', servicoEditandoId)
      : await supabase.from('servicos').insert({ ...payload, feito: false });

    if (error) {
      alert(`Erro ao salvar serviço: ${error.message}`);
      return;
    }

    setModalServico(false);
    setServicoEditandoId(null);
    await carregarDadosOperacionais(empresa.id);
  }

  async function alternarFeitoServico(srv: Servico) {
    if (!empresa) return;
    const novoStatus = !srv.feito;

    setServicos((prev) =>
      prev.map((item) =>
        item.id === srv.id
          ? {
              ...item,
              feito: novoStatus,
              concluido_em: novoStatus ? new Date().toISOString() : null,
            }
          : item
      )
    );

    const { error } = await supabase
      .from('servicos')
      .update({
        feito: novoStatus,
        concluido_em: novoStatus ? new Date().toISOString() : null,
      })
      .eq('id', srv.id);

    if (error) {
      alert(`Erro ao atualizar status: ${error.message}`);
      await carregarDadosOperacionais(empresa.id);
    }
  }

  async function persistirTabelaValores(novaTabela: MapaPrecosServicos) {
    if (!empresa) return;
    setSalvandoValores(true);

    if (config?.id) {
      const { error } = await supabase
        .from('configuracoes_ambiente')
        .update({
          precos_servicos_padrao: novaTabela,
          atualizado_em: new Date().toISOString(),
        } as any)
        .eq('id', config.id);

      setSalvandoValores(false);
      if (error) {
        alert(`Erro ao salvar valores: ${error.message}`);
        return;
      }
      setConfig((prev) =>
        prev ? ({ ...prev, precos_servicos_padrao: novaTabela } as any) : prev
      );
    } else {
      const { data: criada, error } = await supabase
        .from('configuracoes_ambiente')
        .insert({
          empresa_id: empresa.id,
          precos_servicos_padrao: novaTabela,
        } as any)
        .select('*')
        .single();

      setSalvandoValores(false);
      if (error) {
        alert(`Erro ao salvar valores: ${error.message}`);
        return;
      }
      if (criada) setConfig(criada);
    }
  }

  async function handleAdicionarNovoTipoServico(e: React.FormEvent) {
    e.preventDefault();
    const nomeLimpo = novoTipoServicoNome.trim();
    if (!nomeLimpo) return;

    const valorNum = parseFloat(novoTipoServicoValor.replace(',', '.')) || 0;
    const atualizada: MapaPrecosServicos = {
      ...mapaPrecos,
      [nomeLimpo]: {
        ativo: true,
        valor_padrao: valorNum,
      },
    };

    setMapaPrecos(atualizada);
    setNovoTipoServicoNome('');
    setNovoTipoServicoValor('');
    await persistirTabelaValores(atualizada);
  }

  async function handleRemoverTipoServico(nomeTipo: string) {
    if (Object.keys(mapaPrecos).length <= 1) {
      alert('Mantenha pelo menos um tipo de serviço cadastrado.');
      return;
    }
    const copia = { ...mapaPrecos };
    delete copia[nomeTipo];
    setMapaPrecos(copia);
    await persistirTabelaValores(copia);
  }

  async function handleCadastrarFuncionario(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa || !novoFunc.nome || !novoFunc.email || !novoFunc.senha) return;
    setCriandoFunc(true);

    try {
      const ephemeral = createEphemeralAuthClient();
      const { data: signUpData, error: signUpError } = await ephemeral.auth.signUp({
        email: novoFunc.email.trim(),
        password: novoFunc.senha,
        options: { data: { nome: novoFunc.nome } },
      });

      if (signUpError || !signUpData.user) {
        alert(`Erro ao criar acesso: ${signUpError?.message || 'Falha no cadastro'}`);
        return;
      }

      const { error: insertError } = await supabase.from('usuarios').insert({
        id: signUpData.user.id,
        empresa_id: empresa.id,
        nome: novoFunc.nome.trim(),
        email: novoFunc.email.trim(),
        perfil: novoFunc.perfil,
        telefone: novoFunc.telefone.trim() || null,
        ativo: true,
      });

      if (insertError) {
        alert(`Erro ao salvar funcionário na equipe: ${insertError.message}`);
        return;
      }

      setNovoFunc({ nome: '', email: '', senha: '', telefone: '', perfil: 'tecnico' });
      await carregarDadosOperacionais(empresa.id);
    } finally {
      setCriandoFunc(false);
    }
  }

  async function handleExcluirFuncionario(func: Usuario) {
    if (!empresa || !usuario) return;
    if (func.id === usuario.id) {
      alert('Você não pode excluir o próprio usuário logado.');
      return;
    }

    const confirmou = window.confirm(
      `Deseja realmente excluir "${func.nome}" da equipe? Esta ação não pode ser desfeita.`
    );
    if (!confirmou) return;

    setRemovendoUsuarioId(func.id);
    try {
      await supabase
        .from('servicos')
        .update({ tecnico_id: null })
        .eq('empresa_id', empresa.id)
        .eq('tecnico_id', func.id);

      const { error } = await supabase
        .from('usuarios')
        .delete()
        .eq('id', func.id)
        .eq('empresa_id', empresa.id);

      if (error) {
        alert(`Não foi possível excluir o usuário: ${error.message}`);
        return;
      }

      setTecnicos((prev) => prev.filter((item) => item.id !== func.id));
    } finally {
      setRemovendoUsuarioId(null);
    }
  }

  // Filtros calculados da Agenda (inclui busca por nome do cliente)
  const servicosAgendaDia = useMemo(() => {
    const termo = buscaServico.trim().toLowerCase();
    return servicos.filter((s) => {
      if (!termo && s.data_agendamento !== dataFiltroAgenda) return false;
      if (filtroStatusAgenda === 'pendentes' && s.feito) return false;
      if (filtroStatusAgenda === 'feitos' && !s.feito) return false;

      if (termo) {
        const nomeCli = (s.clientes?.nome || '').toLowerCase();
        const tipoSrv = (s.tipo_servico || '').toLowerCase();
        const descSrv = (s.descricao || '').toLowerCase();
        return (
          nomeCli.includes(termo) ||
          tipoSrv.includes(termo) ||
          descSrv.includes(termo)
        );
      }
      return true;
    });
  }, [servicos, dataFiltroAgenda, filtroStatusAgenda, buscaServico]);

  const resumoFinanceiro = useMemo(() => {
    const hoje = new Date(`${hojeISO}T00:00:00`);
    const filtrados = servicos.filter((s) => {
      const dt = new Date(`${s.data_agendamento}T00:00:00`);
      if (filtroPeriodo === 'hoje') return s.data_agendamento === hojeISO;
      if (filtroPeriodo === 'semana') {
        const diffDias = (hoje.getTime() - dt.getTime()) / (1000 * 3600 * 24);
        return diffDias >= -7 && diffDias <= 7;
      }
      if (filtroPeriodo === 'mes') {
        return (
          dt.getMonth() === hoje.getMonth() &&
          dt.getFullYear() === hoje.getFullYear()
        );
      }
      return (
        s.data_agendamento >= dataInicioCustom &&
        s.data_agendamento <= dataFimCustom
      );
    });

    const rendaRealizada = filtrados
      .filter((s) => s.feito)
      .reduce((acc, s) => acc + Number(s.valor), 0);
    const valorPendente = filtrados
      .filter((s) => !s.feito)
      .reduce((acc, s) => acc + Number(s.valor), 0);

    return {
      rendaRealizada,
      valorPendente,
      previsaoTotal: rendaRealizada + valorPendente,
      qtdFeitos: filtrados.filter((s) => s.feito).length,
      qtdPendentes: filtrados.filter((s) => !s.feito).length,
    };
  }, [servicos, filtroPeriodo, dataInicioCustom, dataFimCustom, hojeISO]);

  const corPrimaria = config?.cor_primaria_custom || '#1D4ED8';

  const corFlocoHeader = useMemo(() => {
    const hex = corPrimaria.toLowerCase();
    if (
      hex.includes('ef4444') ||
      hex.includes('dc2626') ||
      hex.includes('e11d48') ||
      hex.includes('f43f5e') ||
      hex.includes('b91c1c') ||
      hex.includes('ff')
    ) {
      return '#FBCFE8';
    }
    if (hex.includes('10b981') || hex.includes('059669') || hex.includes('16a34a')) {
      return '#A7F3D0';
    }
    if (hex.includes('f59e0b') || hex.includes('d97706') || hex.includes('ea580c')) {
      return '#FDE68A';
    }
    return '#BAE6FD';
  }, [corPrimaria]);

  const bgPage = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-[#0F172A]';
  const bgCard = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-[#E2E8F0] text-[#0F172A]';
  const textMuted = darkMode ? 'text-slate-400' : 'text-[#64748B]';
  const inputClass = darkMode
    ? 'w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-slate-100 text-sm focus:outline-none focus:border-sky-500'
    : 'w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] text-sm focus:outline-none focus:border-[#1D4ED8]';

  // Tela de Login alinhada com Flocos de Neve
  if (!usuario || !empresa) {
    return (
      <div className={`min-h-screen flex flex-col ${bgPage}`}>
        <div className="relative overflow-hidden bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#0284C7] text-white px-6 pt-10 pb-10 rounded-b-[2rem] shadow-lg">
          <FundoFlocosNeve corFloco="#BAE6FD" />
          <div className="relative z-10 max-w-md mx-auto">
            <div className="flex items-center justify-between">
              <div className="bg-white/95 backdrop-blur px-4 py-2.5 rounded-2xl inline-flex shadow-md">
                <ClimaControlLogo size={36} subtitle="HVAC Gestão & Campo" />
              </div>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
                title={darkMode ? 'Ativar Modo Claro' : 'Ativar Modo Noturno'}
              >
                {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
            </div>
            <h1 className="text-2xl font-bold mt-6">Entrar</h1>
            <p className="text-sky-100 text-sm mt-1">
              Acesse sua conta para gerenciar atendimentos em campo.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleLoginMobile}
          className="max-w-md w-full mx-auto px-6 pt-6 pb-8"
        >
          <div className={`rounded-3xl shadow-xl border p-6 space-y-4 ${bgCard}`}>
            <div>
              <label className={`block text-xs font-bold uppercase mb-1.5 ${textMuted}`}>
                E-mail
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com.br"
                className={inputClass}
              />
            </div>

            <div>
              <label className={`block text-xs font-bold uppercase mb-1.5 ${textMuted}`}>
                Senha
              </label>
              <input
                type="password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>

            {erroAuth && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{erroAuth}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={carregando}
              className="w-full py-3.5 rounded-2xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white font-bold text-sm shadow-md transition cursor-pointer"
            >
              {carregando ? 'Conectando...' : 'Entrar'}
            </button>
          </div>
        </form>

        <p className={`text-center text-xs mt-auto pb-6 ${textMuted}`}>
          Conexão criptografada HTTPS • Sincronização em tempo real
        </p>
      </div>
    );
  }

  const isGestor = usuario.perfil === 'gestor';

  return (
    <div className={`min-h-screen pb-24 ${bgPage}`}>
      {/* Cabeçalho da Empresa com Gradiente e Flocos de Neve */}
      <header
        style={{
          background: `linear-gradient(135deg, ${corPrimaria} 0%, ${corPrimaria}dd 100%)`,
        }}
        className="relative overflow-hidden text-white px-5 pt-5 pb-6 rounded-b-3xl shadow-md sticky top-0 z-20"
      >
        <FundoFlocosNeve corFloco={corFlocoHeader} />
        <div className="relative z-10 max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {empresa.logo_url ? (
              <img
                src={empresa.logo_url}
                alt={empresa.nome}
                className="w-12 h-12 rounded-2xl object-contain bg-white p-1.5 shadow shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center font-extrabold text-lg shrink-0">
                {empresa.nome.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-bold text-base leading-tight truncate">{empresa.nome}</h1>
              <p className="text-xs text-white/85 truncate">
                {usuario.nome} • {isGestor ? 'Gestor' : 'Técnico'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={solicitarPermissaoNotificacao}
              className={`p-2 rounded-xl transition cursor-pointer relative ${
                permissaoNotificacao === 'granted'
                  ? 'bg-emerald-500/30 text-white'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
              title={
                permissaoNotificacao === 'granted'
                  ? 'Notificações de serviço ativadas'
                  : 'Ativar alertas de serviços no celular'
              }
            >
              {alertasProximidade.length > 0 ? (
                <BellRing className="w-4 h-4 animate-bounce" />
              ) : (
                <Bell className="w-4 h-4" />
              )}
              {alertasProximidade.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold flex items-center justify-center">
                  {alertasProximidade.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
              title={darkMode ? 'Modo Claro' : 'Modo Noturno'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
              title="Sair"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-4 space-y-4">
        {/* Banner de Alertas de Serviços Próximos */}
        {alertasProximidade.length > 0 && (
          <div className="rounded-2xl border border-amber-400/60 bg-amber-500/15 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wide text-amber-500 flex items-center gap-1.5">
                <BellRing className="w-4 h-4" /> Alerta de Serviço Próximo
              </span>
              {permissaoNotificacao !== 'granted' && (
                <button
                  type="button"
                  onClick={solicitarPermissaoNotificacao}
                  className="text-[11px] font-bold underline text-amber-500 cursor-pointer"
                >
                  Ativar push no celular
                </button>
              )}
            </div>
            {alertasProximidade.map((alerta) => (
              <div key={alerta.id} className={`p-2.5 rounded-xl border text-xs ${bgCard}`}>
                <p className="font-bold">{alerta.titulo}</p>
                <p className={textMuted}>{alerta.detalhe}</p>
              </div>
            ))}
          </div>
        )}

        {/* ==================== ABA AGENDA ==================== */}
        {aba === 'agenda' && (
          <>
            <div className={`rounded-2xl border p-4 shadow-sm space-y-3 ${bgCard}`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold">Agenda de Serviços</h2>
                  <p className={`text-xs ${textMuted}`}>
                    {servicosAgendaDia.length} atendimento(s){' '}
                    {buscaServico.trim() ? 'encontrado(s)' : 'no dia'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => abrirModalNovoServico()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Novo Serviço
                </button>
              </div>

              {/* Campo de Busca por Nome do Cliente ou Serviço */}
              <div className="relative">
                <Search
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${textMuted}`}
                />
                <input
                  type="text"
                  value={buscaServico}
                  onChange={(e) => setBuscaServico(e.target.value)}
                  placeholder="Buscar serviço por nome do cliente..."
                  className={`${inputClass} pl-9 pr-8`}
                />
                {buscaServico && (
                  <button
                    type="button"
                    onClick={() => setBuscaServico('')}
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md cursor-pointer ${textMuted}`}
                    title="Limpar busca"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Navegação de Data */}
              {!buscaServico.trim() && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDataFiltroAgenda((d) => deslocarDiasISO(d, -1))}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      darkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    ←
                  </button>
                  <input
                    type="date"
                    value={dataFiltroAgenda}
                    onChange={(e) => setDataFiltroAgenda(e.target.value)}
                    className={`${inputClass} text-center font-semibold`}
                  />
                  <button
                    type="button"
                    onClick={() => setDataFiltroAgenda((d) => deslocarDiasISO(d, 1))}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                      darkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    →
                  </button>
                </div>
              )}

              {/* Filtro de Status */}
              <div className="grid grid-cols-3 gap-2">
                {(['todos', 'pendentes', 'feitos'] as FiltroStatusAgenda[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFiltroStatusAgenda(st)}
                    className={`py-1.5 rounded-xl text-xs font-bold capitalize border transition cursor-pointer ${
                      filtroStatusAgenda === st
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : darkMode
                        ? 'bg-slate-800 text-slate-300 border-slate-700'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {servicosAgendaDia.length === 0 ? (
                <div
                  className={`rounded-2xl border p-8 text-center text-sm ${bgCard} ${textMuted}`}
                >
                  {buscaServico.trim()
                    ? 'Nenhum serviço encontrado para este nome.'
                    : 'Nenhum serviço agendado para esta data.'}
                </div>
              ) : (
                servicosAgendaDia.map((srv) => {
                  const cli = srv.clientes;
                  const nav = cli ? gerarLinksNavegacao(cli) : null;
                  const linkZap = cli?.telefone_whatsapp
                    ? gerarLinkWhatsApp(
                        cli.telefone_whatsapp,
                        `Olá ${cli.nome}, aqui é da ${empresa.nome} sobre seu atendimento de ${srv.tipo_servico}.`
                      )
                    : null;

                  return (
                    <div
                      key={srv.id}
                      className={`rounded-2xl border p-4 shadow-sm transition ${bgCard} ${
                        srv.feito ? 'opacity-80' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-500 text-xs font-bold">
                              <Clock className="w-3.5 h-3.5" />
                              {srv.data_agendamento.split('-').reverse().join('/')} •{' '}
                              {srv.hora_agendamento.slice(0, 5)}
                            </span>
                            <span className="text-xs font-bold uppercase text-[#1D4ED8] dark:text-sky-400">
                              {srv.tipo_servico}
                            </span>
                          </div>
                          <h3 className="font-bold text-base mt-1.5">
                            {cli?.nome || 'Cliente'}
                          </h3>
                          {srv.descricao && (
                            <p className={`text-xs mt-0.5 ${textMuted}`}>{srv.descricao}</p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-extrabold text-sm text-emerald-500 block">
                            {formatarMoeda(Number(srv.valor))}
                          </span>
                          <button
                            type="button"
                            onClick={() => abrirModalEditarServico(srv)}
                            className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold hover:underline cursor-pointer ${textMuted}`}
                          >
                            <Edit3 className="w-3 h-3" /> Editar
                          </button>
                        </div>
                      </div>

                      {cli && (
                        <div
                          className={`mt-3 pt-3 border-t text-xs space-y-2 ${
                            darkMode ? 'border-slate-800' : 'border-slate-100'
                          }`}
                        >
                          <p className={`flex items-start gap-1.5 ${textMuted}`}>
                            <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                            <span>
                              {cli.rua}, {cli.numero} - {cli.bairro}, {cli.cidade}/{cli.estado}
                            </span>
                          </p>

                          <div className="flex flex-wrap gap-2">
                            {linkZap && (
                              <a
                                href={linkZap}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                              >
                                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                              </a>
                            )}
                            {nav && (
                              <>
                                <a
                                  href={nav.googleMaps}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-500/15 text-sky-500 font-bold"
                                >
                                  <Navigation className="w-3.5 h-3.5" /> Maps
                                </a>
                                <a
                                  href={nav.waze}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-500/15 text-indigo-400 font-bold"
                                >
                                  <Navigation className="w-3.5 h-3.5" /> Waze
                                </a>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => alternarFeitoServico(srv)}
                        className={`mt-3 w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                          srv.feito
                            ? 'bg-emerald-600 text-white'
                            : darkMode
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                            : 'bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE]'
                        }`}
                      >
                        {srv.feito ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" /> FEITO (Concluído)
                          </>
                        ) : (
                          <>
                            <Circle className="w-4 h-4" /> Marcar como FEITO
                          </>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* ==================== ABA CLIENTES ==================== */}
        {aba === 'clientes' && (
          <>
            <div
              className={`rounded-2xl border p-4 shadow-sm flex items-center justify-between ${bgCard}`}
            >
              <div>
                <h2 className="text-sm font-bold">Clientes Cadastrados</h2>
                <p className={`text-xs ${textMuted}`}>{clientes.length} cliente(s) ativo(s)</p>
              </div>
              <button
                type="button"
                onClick={abrirModalNovoCliente}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Novo Cliente
              </button>
            </div>

            <div className="space-y-3">
              {clientes.map((cli) => {
                const nav = gerarLinksNavegacao(cli);
                const linkWhatsApp = gerarLinkWhatsApp(
                  cli.telefone_whatsapp,
                  `Olá ${cli.nome}, aqui é da ${empresa.nome}!`
                );

                return (
                  <div
                    key={cli.id}
                    className={`rounded-2xl border p-4 shadow-sm space-y-2.5 ${bgCard}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-base">{cli.nome}</h3>
                        <p className={`text-xs flex items-center gap-1 mt-0.5 ${textMuted}`}>
                          <Phone className="w-3.5 h-3.5 text-emerald-500" />
                          {cli.telefone_whatsapp}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => abrirModalEditarCliente(cli)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                          darkMode
                            ? 'border-slate-700 bg-slate-800 text-slate-300'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar
                      </button>
                    </div>

                    <p className={`text-xs flex items-start gap-1.5 ${textMuted}`}>
                      <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                      <span>
                        {cli.rua}, {cli.numero} - {cli.bairro}, {cli.cidade}/{cli.estado}
                      </span>
                    </p>

                    {cli.aparelhos_info?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {cli.aparelhos_info.map((ap, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-500 text-[11px] font-semibold"
                          >
                            {ap.marca} {ap.modelo || ''} • {ap.btus} ({ap.ambiente})
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 flex flex-wrap gap-2">
                      {cli.telefone_whatsapp && (
                        <a
                          href={linkWhatsApp}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                        >
                          <MessageCircle className="w-4 h-4" /> WhatsApp
                        </a>
                      )}
                      <a
                        href={nav.googleMaps}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-sky-500/15 text-sky-500 text-xs font-bold"
                      >
                        <Navigation className="w-3.5 h-3.5" /> Maps
                      </a>
                      <a
                        href={nav.waze}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-500/15 text-indigo-400 text-xs font-bold"
                      >
                        <Navigation className="w-3.5 h-3.5" /> Waze
                      </a>
                      <button
                        type="button"
                        onClick={() => abrirModalNovoServico(cli.id)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Agendar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* ==================== ABA FINANCEIRO ==================== */}
        {aba === 'financeiro' && (
          <div className="space-y-4">
            <div className={`rounded-2xl border p-4 shadow-sm space-y-3 ${bgCard}`}>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#1D4ED8]" /> Resumo Financeiro
              </h2>

              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'hoje', label: 'Hoje' },
                    { id: 'semana', label: 'Semana' },
                    { id: 'mes', label: 'Mês' },
                    { id: 'personalizado', label: 'Período' },
                  ] as { id: FiltroPeriodo; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFiltroPeriodo(item.id)}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      filtroPeriodo === item.id
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : darkMode
                        ? 'bg-slate-800 text-slate-300 border-slate-700'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {filtroPeriodo === 'personalizado' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <input
                    type="date"
                    value={dataInicioCustom}
                    onChange={(e) => setDataInicioCustom(e.target.value)}
                    className={inputClass}
                  />
                  <input
                    type="date"
                    value={dataFimCustom}
                    onChange={(e) => setDataFimCustom(e.target.value)}
                    className={inputClass}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div className={`rounded-2xl border p-4 shadow-sm ${bgCard}`}>
                <p className={`text-xs font-bold uppercase ${textMuted}`}>
                  Renda Realizada ({resumoFinanceiro.qtdFeitos} feitos)
                </p>
                <p className="text-2xl font-extrabold text-emerald-500 mt-1">
                  {formatarMoeda(resumoFinanceiro.rendaRealizada)}
                </p>
              </div>

              <div className={`rounded-2xl border p-4 shadow-sm ${bgCard}`}>
                <p className={`text-xs font-bold uppercase ${textMuted}`}>
                  Valor Pendente ({resumoFinanceiro.qtdPendentes} não feitos)
                </p>
                <p className="text-2xl font-extrabold text-amber-500 mt-1">
                  {formatarMoeda(resumoFinanceiro.valorPendente)}
                </p>
              </div>

              <div className="rounded-2xl bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] text-white p-5 shadow-md">
                <p className="text-xs font-bold uppercase text-sky-200">Previsão Total</p>
                <p className="text-3xl font-extrabold mt-1">
                  {formatarMoeda(resumoFinanceiro.previsaoTotal)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ==================== ABA VALORES (GESTOR) ==================== */}
        {aba === 'valores' && isGestor && (
          <div className="space-y-4">
            <form
              onSubmit={handleAdicionarNovoTipoServico}
              className={`rounded-2xl border p-4 shadow-sm space-y-3 ${bgCard}`}
            >
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#1D4ED8]" /> Adicionar Novo Serviço na Tabela
              </h2>
              <p className={`text-xs ${textMuted}`}>
                Crie novos tipos de atendimento além dos padrões para aparecerem na agenda com valor automático.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className={`block text-xs font-bold mb-1 ${textMuted}`}>
                    Nome do Serviço
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Higienização Química / Desinstalação"
                    value={novoTipoServicoNome}
                    onChange={(e) => setNovoTipoServicoNome(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-bold mb-1 ${textMuted}`}>
                    Valor (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="150.00"
                    value={novoTipoServicoValor}
                    onChange={(e) => setNovoTipoServicoValor(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={salvandoValores}
                className="w-full py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Adicionar Serviço
              </button>
            </form>

            <div className={`rounded-2xl border p-4 shadow-sm space-y-3 ${bgCard}`}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Valores Padrão dos Serviços</h3>
                <button
                  type="button"
                  disabled={salvandoValores}
                  onClick={() => persistirTabelaValores(mapaPrecos)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {salvandoValores ? 'Salvando...' : 'Salvar Valores'}
                </button>
              </div>

              <div className="space-y-2.5">
                {Object.entries(mapaPrecos).map(([tipo, cfg]) => (
                  <div
                    key={tipo}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      darkMode ? 'border-slate-800 bg-slate-800/60' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-sm truncate">{tipo}</p>
                      <label
                        className={`inline-flex items-center gap-1.5 text-xs mt-1 ${textMuted}`}
                      >
                        <input
                          type="checkbox"
                          checked={cfg.ativo}
                          onChange={(e) =>
                            setMapaPrecos((prev) => ({
                              ...prev,
                              [tipo]: { ...prev[tipo], ativo: e.target.checked },
                            }))
                          }
                        />
                        Ativo na agenda
                      </label>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold ${textMuted}`}>R$</span>
                      <input
                        type="number"
                        step="0.01"
                        value={cfg.valor_padrao}
                        onChange={(e) =>
                          setMapaPrecos((prev) => ({
                            ...prev,
                            [tipo]: {
                              ...prev[tipo],
                              valor_padrao: parseFloat(e.target.value) || 0,
                            },
                          }))
                        }
                        className={`w-24 px-2.5 py-1.5 rounded-lg border text-sm font-bold text-right ${
                          darkMode
                            ? 'border-slate-700 bg-slate-900 text-slate-100'
                            : 'border-slate-300 bg-white text-slate-900'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoverTipoServico(tipo)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                        title="Remover tipo de serviço"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== ABA EQUIPE (GESTOR) ==================== */}
        {aba === 'equipe' && isGestor && (
          <div className="space-y-4">
            <form
              onSubmit={handleCadastrarFuncionario}
              className={`rounded-2xl border p-4 shadow-sm space-y-3 ${bgCard}`}
            >
              <h2 className="text-sm font-bold flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#1D4ED8]" /> Cadastrar Funcionário
              </h2>

              <input
                type="text"
                required
                placeholder="Nome completo"
                value={novoFunc.nome}
                onChange={(e) => setNovoFunc((p) => ({ ...p, nome: e.target.value }))}
                className={inputClass}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="email"
                  required
                  placeholder="E-mail de acesso"
                  value={novoFunc.email}
                  onChange={(e) => setNovoFunc((p) => ({ ...p, email: e.target.value }))}
                  className={inputClass}
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Senha (mín. 6 caracteres)"
                  value={novoFunc.senha}
                  onChange={(e) => setNovoFunc((p) => ({ ...p, senha: e.target.value }))}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Telefone / WhatsApp"
                  value={novoFunc.telefone}
                  onChange={(e) => setNovoFunc((p) => ({ ...p, telefone: e.target.value }))}
                  className={inputClass}
                />
                <select
                  value={novoFunc.perfil}
                  onChange={(e) =>
                    setNovoFunc((p) => ({
                      ...p,
                      perfil: e.target.value as 'tecnico' | 'gestor',
                    }))
                  }
                  className={inputClass}
                >
                  <option value="tecnico">Técnico</option>
                  <option value="gestor">Gestor</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={criandoFunc}
                className="w-full py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
              >
                {criandoFunc ? 'Cadastrando...' : 'Adicionar Funcionário'}
              </button>
            </form>

            <div className={`rounded-2xl border p-4 shadow-sm space-y-3 ${bgCard}`}>
              <h3 className="text-sm font-bold">Equipe da Empresa ({tecnicos.length})</h3>
              <div className="space-y-2.5">
                {tecnicos.map((func) => (
                  <div
                    key={func.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                      darkMode ? 'border-slate-800 bg-slate-800/60' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{func.nome}</p>
                      <p className={`text-xs truncate ${textMuted}`}>
                        {func.email} •{' '}
                        <span className="uppercase font-semibold">{func.perfil}</span>
                      </p>
                    </div>

                    {func.id !== usuario.id && (
                      <button
                        type="button"
                        disabled={removendoUsuarioId === func.id}
                        onClick={() => handleExcluirFuncionario(func)}
                        className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-500 transition cursor-pointer shrink-0"
                        title="Excluir usuário definitivamente"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ==================== MODAL NOVO / EDITAR SERVIÇO ==================== */}
      {modalServico && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={salvarServico}
            className={`w-full max-w-md rounded-3xl border p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto ${bgCard}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {servicoEditandoId ? 'Editar Serviço' : 'Novo Serviço'}
              </h3>
              <button
                type="button"
                onClick={() => setModalServico(false)}
                className="p-1.5 rounded-lg hover:bg-slate-500/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className={`block text-xs font-bold mb-1.5 ${textMuted}`}>Cliente</label>
              <select
                required
                value={novoServico.cliente_id}
                onChange={(e) =>
                  setNovoServico((p) => ({ ...p, cliente_id: e.target.value }))
                }
                className={inputClass}
              >
                <option value="">Selecione o cliente...</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="min-w-0">
                <label className={`block text-xs font-bold mb-1.5 ${textMuted}`}>
                  Data do Atendimento
                </label>
                <input
                  type="date"
                  required
                  value={novoServico.data_agendamento}
                  onChange={(e) =>
                    setNovoServico((p) => ({ ...p, data_agendamento: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>

              <div className="min-w-0">
                <label className={`block text-xs font-bold mb-1.5 ${textMuted}`}>
                  Horário
                </label>
                <input
                  type="time"
                  required
                  value={novoServico.hora_agendamento}
                  onChange={(e) =>
                    setNovoServico((p) => ({ ...p, hora_agendamento: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="min-w-0">
                <label className={`block text-xs font-bold mb-1.5 ${textMuted}`}>
                  Tipo de Serviço
                </label>
                <select
                  value={novoServico.tipo_servico}
                  onChange={(e) => handleChangeTipoServico(e.target.value)}
                  className={inputClass}
                >
                  {tiposServicosDisponiveis.map(([tipo]) => (
                    <option key={tipo} value={tipo}>
                      {tipo}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label className={`block text-xs font-bold mb-1.5 ${textMuted}`}>
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={novoServico.valor}
                  onChange={(e) =>
                    setNovoServico((p) => ({ ...p, valor: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={`block text-xs font-bold mb-1.5 ${textMuted}`}>
                Técnico Responsável
              </label>
              <select
                value={novoServico.tecnico_id}
                onChange={(e) =>
                  setNovoServico((p) => ({ ...p, tecnico_id: e.target.value }))
                }
                className={inputClass}
              >
                {tecnicos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block text-xs font-bold mb-1.5 ${textMuted}`}>
                Observações / Descrição
              </label>
              <textarea
                rows={2}
                value={novoServico.descricao}
                onChange={(e) =>
                  setNovoServico((p) => ({ ...p, descricao: e.target.value }))
                }
                placeholder="Detalhes do atendimento..."
                className={inputClass}
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalServico(false)}
                className={`flex-1 py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                  darkMode ? 'border-slate-700' : 'border-slate-200'
                }`}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
              >
                Salvar Serviço
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL NOVO / EDITAR CLIENTE ==================== */}
      {modalCliente && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={salvarCliente}
            className={`w-full max-w-md rounded-3xl border p-5 shadow-2xl space-y-3 max-h-[90vh] overflow-y-auto ${bgCard}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {clienteEditandoId ? 'Editar Cliente' : 'Novo Cliente'}
              </h3>
              <button
                type="button"
                onClick={() => setModalCliente(false)}
                className="p-1.5 rounded-lg hover:bg-slate-500/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              type="text"
              required
              placeholder="Nome do cliente"
              value={novoCliente.nome}
              onChange={(e) => setNovoCliente((p) => ({ ...p, nome: e.target.value }))}
              className={inputClass}
            />

            <input
              type="tel"
              required
              placeholder="WhatsApp (ex: 62999998888)"
              value={novoCliente.telefone_whatsapp}
              onChange={(e) =>
                setNovoCliente((p) => ({ ...p, telefone_whatsapp: e.target.value }))
              }
              className={inputClass}
            />

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder="Rua"
                value={novoCliente.rua}
                onChange={(e) => setNovoCliente((p) => ({ ...p, rua: e.target.value }))}
                className={`${inputClass} col-span-2`}
              />
              <input
                type="text"
                required
                placeholder="Nº"
                value={novoCliente.numero}
                onChange={(e) => setNovoCliente((p) => ({ ...p, numero: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Bairro"
                value={novoCliente.bairro}
                onChange={(e) => setNovoCliente((p) => ({ ...p, bairro: e.target.value }))}
                className={inputClass}
              />
              <input
                type="text"
                required
                placeholder="Cidade"
                value={novoCliente.cidade}
                onChange={(e) => setNovoCliente((p) => ({ ...p, cidade: e.target.value }))}
                className={inputClass}
              />
            </div>

            <button
              type="button"
              onClick={capturarGPSAtual}
              className="w-full py-2 rounded-xl bg-sky-500/15 text-sky-500 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Crosshair className="w-4 h-4" />
              {novoCliente.latitude
                ? `GPS Capturado (${novoCliente.latitude}, ${novoCliente.longitude})`
                : 'Capturar Localização GPS Atual'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Marca do Ar (ex: LG)"
                value={novoCliente.marca_aparelho}
                onChange={(e) =>
                  setNovoCliente((p) => ({ ...p, marca_aparelho: e.target.value }))
                }
                className={inputClass}
              />
              <input
                type="text"
                placeholder="BTUs (ex: 12.000 BTUs)"
                value={novoCliente.btus_aparelho}
                onChange={(e) =>
                  setNovoCliente((p) => ({ ...p, btus_aparelho: e.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalCliente(false)}
                className={`flex-1 py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                  darkMode ? 'border-slate-700' : 'border-slate-200'
                }`}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer"
              >
                Salvar Cliente
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== BARRA DE NAVEGAÇÃO INFERIOR ==================== */}
      <nav
        className={`fixed bottom-0 inset-x-0 border-t px-2 py-2 z-30 ${
          darkMode
            ? 'bg-slate-900/95 border-slate-800'
            : 'bg-white/95 border-[#E2E8F0]'
        } backdrop-blur`}
      >
        <div className="max-w-xl mx-auto flex items-center justify-around">
          <button
            type="button"
            onClick={() => setAba('agenda')}
            className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
              aba === 'agenda' ? 'text-[#1D4ED8] dark:text-sky-400' : textMuted
            }`}
          >
            <Calendar className="w-5 h-5" />
            Agenda
          </button>

          <button
            type="button"
            onClick={() => setAba('clientes')}
            className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
              aba === 'clientes' ? 'text-[#1D4ED8] dark:text-sky-400' : textMuted
            }`}
          >
            <Users className="w-5 h-5" />
            Clientes
          </button>

          <button
            type="button"
            onClick={() => setAba('financeiro')}
            className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
              aba === 'financeiro' ? 'text-[#1D4ED8] dark:text-sky-400' : textMuted
            }`}
          >
            <DollarSign className="w-5 h-5" />
            Financeiro
          </button>

          {isGestor && (
            <>
              <button
                type="button"
                onClick={() => setAba('valores')}
                className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
                  aba === 'valores' ? 'text-[#1D4ED8] dark:text-sky-400' : textMuted
                }`}
              >
                <Wrench className="w-5 h-5" />
                Valores
              </button>

              <button
                type="button"
                onClick={() => setAba('equipe')}
                className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
                  aba === 'equipe' ? 'text-[#1D4ED8] dark:text-sky-400' : textMuted
                }`}
              >
                <UserPlus className="w-5 h-5" />
                Equipe
              </button>
            </>
          )}
        </div>
      </nav>
    </div>
  );
}