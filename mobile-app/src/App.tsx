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
  Bell,
  FileText,
  ShieldAlert,
  Send,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  UserPlus,
  Sliders,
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
  PeriodicidadeContrato,
  PeriodicidadePreventivaServico,
  StatusContrato,
  Contrato,
  ManutencaoPreventiva,
  LogWhatsAppPreventiva,
  AbasTecnicoConfig,
  PerfilUsuario,
} from '../../shared/types';

type AbaMobile =
  | 'agenda'
  | 'clientes'
  | 'preventiva'
  | 'contratos'
  | 'financeiro'
  | 'valores'
  | 'funcionarios';

type FiltroPeriodo = 'hoje' | 'semana' | 'mes' | 'personalizado';

const ABAS_TECNICO_DEFAULT: AbasTecnicoConfig = {
  agenda: true,
  clientes: true,
  preventiva: false,
  contratos: false,
  financeiro: false,
};

const PRECOS_PADRAO_DEFAULT: Record<string, { ativo: boolean; valor_padrao: number }> = {
  Limpeza: { ativo: true, valor_padrao: 250 },
  Instalacao: { ativo: true, valor_padrao: 650 },
  Manutencao: { ativo: true, valor_padrao: 200 },
  'Recarga de Gas': { ativo: true, valor_padrao: 220 },
  Reparo: { ativo: true, valor_padrao: 180 },
};

function formatarMoeda(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatarDataBR(dataISO: string): string {
  if (!dataISO) return '—';
  const partes = dataISO.split('T')[0].split('-');
  if (partes.length !== 3) return dataISO;
  return partes[2] + '/' + partes[1] + '/' + partes[0];
}

function adicionarMesesISO(
  dataBaseISO: string,
  periodicidade: PeriodicidadeContrato | PeriodicidadePreventivaServico
): string {
  const mesesMap: Record<string, number> = {
    mensal: 1,
    bimestral: 2,
    trimestral: 3,
    semestral: 6,
    anual: 12,
  };
  const meses = mesesMap[periodicidade] || 3;
  const base = dataBaseISO ? new Date(dataBaseISO + 'T12:00:00') : new Date();
  base.setMonth(base.getMonth() + meses);
  return base.toISOString().split('T')[0];
}

function labelPeriodicidade(p?: string | null): string {
  const mapa: Record<string, string> = {
    nenhuma: 'Sem preventiva',
    mensal: 'Mensal (1 mês)',
    bimestral: 'Bimestral (2 meses)',
    trimestral: 'Trimestral (3 meses)',
    semestral: 'Semestral (6 meses)',
    anual: 'Anual (12 meses)',
  };
  return (p && mapa[p]) || 'Trimestral (3 meses)';
}

function gerarLinksNavegacao(cliente: Cliente) {
  const enderecoTexto = encodeURIComponent(
    cliente.rua +
      ', ' +
      cliente.numero +
      ' - ' +
      cliente.bairro +
      ', ' +
      cliente.cidade +
      ' - ' +
      cliente.estado
  );
  const queryCoord =
    cliente.latitude && cliente.longitude
      ? cliente.latitude + ',' + cliente.longitude
      : enderecoTexto;

  return {
    googleMaps:
      cliente.link_maps || 'https://www.google.com/maps/search/?api=1&query=' + queryCoord,
    waze: 'https://waze.com/ul?q=' + queryCoord + '&navigate=yes',
  };
}

export default function MobileFieldApp() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [config, setConfig] = useState<ConfiguracaoAmbiente | null>(null);

  const [email, setEmail] = useState('lucas@polarisclima.com.br');
  const [senha, setSenha] = useState('Senha@123');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [erroAuth, setErroAuth] = useState('');
  const [carregando, setCarregando] = useState(true);

  const [aba, setAba] = useState<AbaMobile>('agenda');
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [tecnicos, setTecnicos] = useState<Usuario[]>([]);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [preventivas, setPreventivas] = useState<ManutencaoPreventiva[]>([]);
  const [logsWhatsapp, setLogsWhatsapp] = useState<LogWhatsAppPreventiva[]>([]);

  // Filtros da Agenda e Financeiro
  const hojeISO = new Date().toISOString().split('T')[0];
  const [dataFiltroAgenda, setDataFiltroAgenda] = useState<string>(hojeISO);
  const [exibirTodosServicos, setExibirTodosServicos] = useState<boolean>(false);
  const [filtroPeriodo, setFiltroPeriodo] = useState<FiltroPeriodo>('mes');
  const [dataInicioCustom, setDataInicioCustom] = useState<string>(hojeISO);
  const [dataFimCustom, setDataFimCustom] = useState<string>(hojeISO);

  // Modal Novo / Editar Cliente
  const [modalCliente, setModalCliente] = useState(false);
  const [clienteEditandoId, setClienteEditandoId] = useState<string | null>(null);
  const [novoCliente, setNovoCliente] = useState({
    nome: '',
    telefone_whatsapp: '',
    observacoes: '',
    marca_aparelho: '',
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

  // Modal Novo / Editar Serviço (Agenda)
  const [modalServico, setModalServico] = useState(false);
  const [servicoEditandoId, setServicoEditandoId] = useState<string | null>(null);
  const [novoServico, setNovoServico] = useState({
    cliente_id: '',
    tecnico_id: '',
    data_agendamento: hojeISO,
    hora_agendamento: '09:00',
    tipo_servico: 'Limpeza' as TipoServicoHVAC,
    periodicidade_preventiva: 'nenhuma' as PeriodicidadePreventivaServico,
    descricao: '',
    valor: '250.00',
    feito: false,
  });

  // Modal Novo / Editar Contrato
  const [modalContrato, setModalContrato] = useState(false);
  const [contratoEditandoId, setContratoEditandoId] = useState<string | null>(null);
  const [formContrato, setFormContrato] = useState({
    cliente_id: '',
    periodicidade: 'trimestral' as PeriodicidadeContrato,
    data_inicio: hojeISO,
    data_renovacao: adicionarMesesISO(hojeISO, 'anual'),
    proxima_execucao: adicionarMesesISO(hojeISO, 'trimestral'),
    valor_recorrente: '250.00',
    dias_antecedencia_alerta: 3,
    status: 'ativo' as StatusContrato,
    observacoes: '',
    criar_proxima_execucao_agenda: true,
    tecnico_id_execucao: '',
  });
  const [salvandoContrato, setSalvandoContrato] = useState(false);
  const [enviandoWhatsId, setEnviandoWhatsId] = useState<string | null>(null);

  // Aba Valores (Gestor)
  const [precosEditando, setPrecosEditando] = useState<
    Record<string, { ativo: boolean; valor_padrao: number }>
  >(PRECOS_PADRAO_DEFAULT);
  const [salvandoPrecos, setSalvandoPrecos] = useState(false);

  // Aba Funcionários (Gestor)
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

  // Sincronização Realtime
  useEffect(() => {
    if (!empresa?.id) return;

    const channel = supabase
      .channel('empresa-realtime-' + empresa.id)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'servicos',
          filter: 'empresa_id=eq.' + empresa.id,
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
          filter: 'empresa_id=eq.' + empresa.id,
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
          filter: 'empresa_id=eq.' + empresa.id,
        },
        (payload: RealtimePostgresChangesPayload<ConfiguracaoAmbiente>) => {
          const novaCfg = payload.new as ConfiguracaoAmbiente;
          setConfig(novaCfg);
          if (novaCfg.precos_servicos_padrao) {
            setPrecosEditando(novaCfg.precos_servicos_padrao);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [empresa?.id]);

  // Controle das abas permitidas conforme perfil e configuração do Super Admin
  const abasPermitidas = useMemo<AbaMobile[]>(() => {
    if (!usuario) return ['agenda', 'clientes'];

    if (usuario.perfil === 'gestor' || usuario.perfil === 'super_admin') {
      const lista: AbaMobile[] = ['agenda', 'clientes', 'preventiva', 'contratos'];
      if (config?.modulo_financeiro_detalhado !== false) {
        lista.push('financeiro');
      }
      lista.push('valores', 'funcionarios');
      return lista;
    }

    // Perfil técnico: segue estritamente a configuração do Super Admin (padrão: apenas Agenda e Clientes)
    const cfgTec: AbasTecnicoConfig = {
      ...ABAS_TECNICO_DEFAULT,
      ...(config?.abas_tecnico || {}),
    };

    const listaTec: AbaMobile[] = [];
    if (cfgTec.agenda) listaTec.push('agenda');
    if (cfgTec.clientes) listaTec.push('clientes');
    if (cfgTec.preventiva) listaTec.push('preventiva');
    if (cfgTec.contratos) listaTec.push('contratos');
    if (cfgTec.financeiro && config?.modulo_financeiro_detalhado !== false) {
      listaTec.push('financeiro');
    }

    return listaTec.length > 0 ? listaTec : ['agenda', 'clientes'];
  }, [usuario, config]);

  // Redireciona automaticamente caso a aba atual deixe de ser permitida
  useEffect(() => {
    if (abasPermitidas.length > 0 && !abasPermitidas.includes(aba)) {
      setAba(abasPermitidas[0]);
    }
  }, [abasPermitidas, aba]);

  async function iniciarSessaoMobile() {
    setCarregando(true);
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      await carregarPerfilEmpresa(data.session.user.id);
    }
    setCarregando(false);
  }

  async function handleLogin(e: React.FormEvent) {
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

    await carregarPerfilEmpresa(data.user.id);
    setCarregando(false);
  }

  async function carregarPerfilEmpresa(userId: string) {
    const { data: usr } = await supabase
      .from('usuarios')
      .select('*, empresas(*)')
      .eq('id', userId)
      .single();

    if (!usr || !usr.ativo || !usr.empresa_id || !usr.empresas?.ativo) {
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

    if (cfg) {
      setConfig(cfg);
      if (cfg.precos_servicos_padrao) {
        setPrecosEditando(cfg.precos_servicos_padrao);
      }
    }

    await carregarDadosOperacionais(usr.empresa_id);
  }

  async function carregarDadosOperacionais(empresaId: string) {
    const [resCli, resSrv, resTec, resCtr, resPrev, resLogs] = await Promise.all([
      supabase.from('clientes').select('*').eq('empresa_id', empresaId).order('nome'),
      supabase
        .from('servicos')
        .select('*, clientes(*), tecnico:usuarios!servicos_tecnico_id_fkey(id, nome)')
        .eq('empresa_id', empresaId)
        .order('data_agendamento', { ascending: true })
        .order('hora_agendamento', { ascending: true }),
      supabase
        .from('usuarios')
        .select('*')
        .eq('empresa_id', empresaId)
        .eq('ativo', true)
        .order('nome'),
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
        .limit(50),
    ]);

    if (resCli.data) setClientes(resCli.data);
    if (resSrv.data) setServicos(resSrv.data);
    if (resTec.data) setTecnicos(resTec.data);
    if (resCtr.data) setContratos(resCtr.data);
    if (resPrev.data) setPreventivas(resPrev.data);
    if (resLogs.data) setLogsWhatsapp(resLogs.data);
  }

  // Gera registro na aba Preventiva quando um serviço com periodicidade preventiva é concluído
  async function gerarPreventivaAoConcluirServico(servico: Servico) {
    if (!empresa?.id) return;
    const periodicidade = servico.periodicidade_preventiva;
    if (!periodicidade || periodicidade === 'nenhuma') return;

    const { data: existente } = await supabase
      .from('manutencoes_preventivas')
      .select('id')
      .eq('empresa_id', empresa.id)
      .eq('servico_origem_id', servico.id)
      .eq('status', 'pendente')
      .limit(1);

    if (existente && existente.length > 0) return;

    const dataProxima = adicionarMesesISO(hojeISO, periodicidade);

    await supabase.from('manutencoes_preventivas').insert({
      empresa_id: empresa.id,
      contrato_id: null,
      servico_origem_id: servico.id,
      cliente_id: servico.cliente_id,
      data_prevista: dataProxima,
      status: 'pendente',
      periodicidade: periodicidade,
      observacoes:
        'Preventiva ' +
        periodicidade +
        ' gerada após conclusão de ' +
        servico.tipo_servico +
        ' em ' +
        formatarDataBR(hojeISO),
    });
  }

  async function alternarStatusServico(servico: Servico) {
    const novoFeito = !servico.feito;
    const { error } = await supabase
      .from('servicos')
      .update({
        feito: novoFeito,
        concluido_em: novoFeito ? new Date().toISOString() : null,
      })
      .eq('id', servico.id);

    if (!error) {
      if (novoFeito) {
        await gerarPreventivaAoConcluirServico(servico);
      }
      if (empresa?.id) {
        await carregarDadosOperacionais(empresa.id);
      }
    }
  }

  function capturarGPSAtual() {
    if (!navigator.geolocation) {
      alert('Geolocalização não suportada neste navegador.');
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
      () => alert('Não foi possível obter o GPS agora. Verifique a permissão de localização.')
    );
  }

  function abrirModalNovoCliente() {
    setClienteEditandoId(null);
    setNovoCliente({
      nome: '',
      telefone_whatsapp: '',
      observacoes: '',
      marca_aparelho: '',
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
      nome: cli.nome,
      telefone_whatsapp: cli.telefone_whatsapp,
      observacoes: cli.observacoes || '',
      marca_aparelho: primeiroAp?.marca || '',
      btus_aparelho: primeiroAp?.btus || '12.000 BTUs',
      ambiente_aparelho: primeiroAp?.ambiente || 'Sala',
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
    if (!empresa?.id) return;

    const aparelhos = novoCliente.marca_aparelho
      ? [
          {
            marca: novoCliente.marca_aparelho,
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
    };

    const { error } = clienteEditandoId
      ? await supabase.from('clientes').update(payload).eq('id', clienteEditandoId)
      : await supabase.from('clientes').insert(payload);

    if (error) {
      alert('Erro ao salvar cliente: ' + error.message);
      return;
    }

    setModalCliente(false);
    setClienteEditandoId(null);
    await carregarDadosOperacionais(empresa.id);
  }

  function abrirModalNovoServico(clientePreSelecionado = '') {
    const valorPadrao =
      precosEditando['Limpeza']?.valor_padrao !== undefined
        ? String(precosEditando['Limpeza'].valor_padrao.toFixed(2))
        : '250.00';

    setServicoEditandoId(null);
    setNovoServico({
      cliente_id: clientePreSelecionado,
      tecnico_id: usuario?.perfil === 'tecnico' ? usuario.id : '',
      data_agendamento: dataFiltroAgenda || hojeISO,
      hora_agendamento: '09:00',
      tipo_servico: 'Limpeza',
      periodicidade_preventiva: 'nenhuma',
      descricao: '',
      valor: valorPadrao,
      feito: false,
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
      periodicidade_preventiva: srv.periodicidade_preventiva || 'nenhuma',
      descricao: srv.descricao || '',
      valor: String(Number(srv.valor).toFixed(2)),
      feito: srv.feito,
    });
    setModalServico(true);
  }

  async function salvarServico(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa?.id || !novoServico.cliente_id) return;

    const payload = {
      empresa_id: empresa.id,
      cliente_id: novoServico.cliente_id,
      tecnico_id: novoServico.tecnico_id || usuario?.id || null,
      data_agendamento: novoServico.data_agendamento,
      hora_agendamento: novoServico.hora_agendamento,
      tipo_servico: novoServico.tipo_servico,
      periodicidade_preventiva: novoServico.periodicidade_preventiva,
      descricao: novoServico.descricao || null,
      valor: Number(novoServico.valor) || 0,
      feito: novoServico.feito,
      concluido_em: novoServico.feito ? new Date().toISOString() : null,
    };

    if (servicoEditandoId) {
      const { data: atualizado, error } = await supabase
        .from('servicos')
        .update(payload)
        .eq('id', servicoEditandoId)
        .select('*')
        .single();

      if (error) {
        alert('Erro ao atualizar serviço: ' + error.message);
        return;
      }

      if (atualizado && atualizado.feito) {
        await gerarPreventivaAoConcluirServico(atualizado);
      }
    } else {
      const { data: criado, error } = await supabase
        .from('servicos')
        .insert(payload)
        .select('*')
        .single();

      if (error) {
        alert('Erro ao agendar serviço: ' + error.message);
        return;
      }

      // Só gera na preventiva se já foi criado como concluído
      if (criado && criado.feito) {
        await gerarPreventivaAoConcluirServico(criado);
      }
    }

    setModalServico(false);
    setServicoEditandoId(null);
    await carregarDadosOperacionais(empresa.id);
  }

  function abrirModalNovoContrato() {
    setContratoEditandoId(null);
    setFormContrato({
      cliente_id: '',
      periodicidade: 'trimestral',
      data_inicio: hojeISO,
      data_renovacao: adicionarMesesISO(hojeISO, 'anual'),
      proxima_execucao: adicionarMesesISO(hojeISO, 'trimestral'),
      valor_recorrente: '250.00',
      dias_antecedencia_alerta: 3,
      status: 'ativo',
      observacoes: '',
      criar_proxima_execucao_agenda: true,
      tecnico_id_execucao: '',
    });
    setModalContrato(true);
  }

  function abrirModalEditarContrato(ctr: Contrato) {
    setContratoEditandoId(ctr.id);
    setFormContrato({
      cliente_id: ctr.cliente_id,
      periodicidade: ctr.periodicidade,
      data_inicio: ctr.data_inicio,
      data_renovacao: ctr.data_renovacao,
      proxima_execucao: ctr.proxima_execucao,
      valor_recorrente: String(Number(ctr.valor_recorrente).toFixed(2)),
      dias_antecedencia_alerta: ctr.dias_antecedencia_alerta ?? 3,
      status: ctr.status,
      observacoes: ctr.observacoes || '',
      criar_proxima_execucao_agenda: false,
      tecnico_id_execucao: '',
    });
    setModalContrato(true);
  }

  async function salvarContrato(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa?.id || !formContrato.cliente_id) return;

    setSalvandoContrato(true);
    try {
      const payloadContrato = {
        empresa_id: empresa.id,
        cliente_id: formContrato.cliente_id,
        periodicidade: formContrato.periodicidade,
        data_inicio: formContrato.data_inicio,
        data_renovacao: formContrato.data_renovacao,
        proxima_execucao: formContrato.proxima_execucao,
        valor_recorrente: Number(formContrato.valor_recorrente) || 0,
        dias_antecedencia_alerta: Number(formContrato.dias_antecedencia_alerta) || 3,
        status: formContrato.status,
        observacoes: formContrato.observacoes || null,
        atualizado_em: new Date().toISOString(),
      };

      if (contratoEditandoId) {
        const { error } = await supabase
          .from('contratos')
          .update(payloadContrato)
          .eq('id', contratoEditandoId);

        if (error) {
          alert('Erro ao editar contrato: ' + error.message);
          return;
        }

        // Atualiza a data prevista da preventiva pendente vinculada a este contrato
        await supabase
          .from('manutencoes_preventivas')
          .update({
            cliente_id: formContrato.cliente_id,
            data_prevista: formContrato.proxima_execucao,
            periodicidade: formContrato.periodicidade,
          })
          .eq('contrato_id', contratoEditandoId)
          .eq('status', 'pendente');

        if (formContrato.criar_proxima_execucao_agenda) {
          await supabase.from('servicos').insert({
            empresa_id: empresa.id,
            cliente_id: formContrato.cliente_id,
            tecnico_id: formContrato.tecnico_id_execucao || usuario?.id || null,
            data_agendamento: formContrato.proxima_execucao,
            hora_agendamento: '09:00',
            tipo_servico: 'Manutencao',
            periodicidade_preventiva: 'nenhuma',
            descricao:
              'Execução de Contrato (' + labelPeriodicidade(formContrato.periodicidade) + ')',
            valor: Number(formContrato.valor_recorrente) || 0,
            feito: false,
          });
        }
      } else {
        const { data: contratoCriado, error } = await supabase
          .from('contratos')
          .insert(payloadContrato)
          .select('*')
          .single();

        if (error || !contratoCriado) {
          alert('Erro ao criar contrato: ' + (error?.message || 'Falha'));
          return;
        }

        // Atualiza / insere ciclo na aba Preventiva
        await supabase.from('manutencoes_preventivas').insert({
          empresa_id: empresa.id,
          contrato_id: contratoCriado.id,
          cliente_id: formContrato.cliente_id,
          data_prevista: formContrato.proxima_execucao,
          status: 'pendente',
          periodicidade: formContrato.periodicidade,
          observacoes: 'Ciclo inicial do contrato (' + formContrato.periodicidade + ')',
        });

        // Se marcada a opção de criar próxima execução, lança também na Agenda
        if (formContrato.criar_proxima_execucao_agenda) {
          await supabase.from('servicos').insert({
            empresa_id: empresa.id,
            cliente_id: formContrato.cliente_id,
            tecnico_id: formContrato.tecnico_id_execucao || usuario?.id || null,
            data_agendamento: formContrato.proxima_execucao,
            hora_agendamento: '09:00',
            tipo_servico: 'Manutencao',
            periodicidade_preventiva: 'nenhuma',
            descricao:
              'Execução de Contrato (' + labelPeriodicidade(formContrato.periodicidade) + ')',
            valor: Number(formContrato.valor_recorrente) || 0,
            feito: false,
          });
        }
      }

      setModalContrato(false);
      setContratoEditandoId(null);
      await carregarDadosOperacionais(empresa.id);
    } finally {
      setSalvandoContrato(false);
    }
  }

  async function excluirContrato(ctr: Contrato) {
    const ok = window.confirm(
      'Deseja excluir o contrato de "' + (ctr.clientes?.nome || 'Cliente') + '"?'
    );
    if (!ok || !empresa?.id) return;

    const { error } = await supabase.from('contratos').delete().eq('id', ctr.id);
    if (error) {
      alert('Erro ao excluir contrato: ' + error.message);
      return;
    }
    await carregarDadosOperacionais(empresa.id);
  }

  async function concluirPreventiva(prev: ManutencaoPreventiva) {
    if (!empresa?.id) return;

    const { error } = await supabase
      .from('manutencoes_preventivas')
      .update({
        status: 'realizada',
        data_conclusao: hojeISO,
      })
      .eq('id', prev.id);

    if (error) {
      alert('Erro ao concluir preventiva: ' + error.message);
      return;
    }

    const periodicidadeCiclo =
      prev.contratos?.periodicidade || prev.periodicidade || 'trimestral';

    if (periodicidadeCiclo && periodicidadeCiclo !== 'mensal') {
      const proximaData = adicionarMesesISO(hojeISO, periodicidadeCiclo);

      if (prev.contrato_id) {
        await supabase
          .from('contratos')
          .update({
            proxima_execucao: proximaData,
            atualizado_em: new Date().toISOString(),
          })
          .eq('id', prev.contrato_id);
      }

      await supabase.from('manutencoes_preventivas').insert({
        empresa_id: empresa.id,
        contrato_id: prev.contrato_id || null,
        servico_origem_id: prev.servico_origem_id || null,
        cliente_id: prev.cliente_id,
        data_prevista: proximaData,
        status: 'pendente',
        periodicidade: periodicidadeCiclo,
        observacoes: 'Próximo ciclo preventivo automático (' + periodicidadeCiclo + ')',
      });
    }

    await carregarDadosOperacionais(empresa.id);
  }

  async function dispararWhatsAppPreventiva(prev: ManutencaoPreventiva) {
    if (!empresa?.id) return;
    setEnviandoWhatsId(prev.id);
    try {
      const { error } = await supabase.functions.invoke('disparar-preventivas-whatsapp', {
        body: { manutencao_id: prev.id },
      });

      if (error) {
        const telefone = (prev.clientes?.telefone_whatsapp || '').replace(/\D/g, '');
        const texto = encodeURIComponent(
          'Olá ' +
            (prev.clientes?.nome || '') +
            '! Lembrete da manutenção preventiva prevista para ' +
            formatarDataBR(prev.data_prevista) +
            '. Podemos confirmar o atendimento?'
        );
        if (telefone) {
          window.open('https://wa.me/55' + telefone + '?text=' + texto, '_blank');
        } else {
          alert('Falha no envio automático: ' + error.message);
        }
      } else {
        alert('Notificação WhatsApp processada!');
      }

      await carregarDadosOperacionais(empresa.id);
    } finally {
      setEnviandoWhatsId(null);
    }
  }

  async function salvarPrecosPadrao(e: React.FormEvent) {
    e.preventDefault();
    if (!config?.id || !empresa?.id) return;
    setSalvandoPrecos(true);
    try {
      const { error } = await supabase
        .from('configuracoes_ambiente')
        .update({
          precos_servicos_padrao: precosEditando,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', config.id);

      if (error) {
        alert('Erro ao salvar valores: ' + error.message);
        return;
      }
      alert('Valores padrão atualizados com sucesso!');
    } finally {
      setSalvandoPrecos(false);
    }
  }

  async function cadastrarFuncionario(e: React.FormEvent) {
    e.preventDefault();
    if (!empresa?.id || !novoFuncionario.email || !novoFuncionario.senha) return;

    setSalvandoFuncionario(true);
    try {
      const ephemeral = createEphemeralAuthClient();
      const { data: signUpData, error: signUpError } = await ephemeral.auth.signUp({
        email: novoFuncionario.email.trim(),
        password: novoFuncionario.senha,
        options: { data: { nome: novoFuncionario.nome } },
      });

      if (signUpError || !signUpData.user) {
        alert('Erro ao criar login: ' + (signUpError?.message || 'Falha'));
        return;
      }

      const { error: insError } = await supabase.from('usuarios').insert({
        id: signUpData.user.id,
        empresa_id: empresa.id,
        nome: novoFuncionario.nome.trim(),
        email: novoFuncionario.email.trim(),
        perfil: novoFuncionario.perfil,
        telefone: novoFuncionario.telefone.trim() || null,
        ativo: true,
      });

      if (insError) {
        alert('Erro ao vincular funcionário: ' + insError.message);
        return;
      }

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

  async function removerFuncionario(usr: Usuario) {
    if (!empresa?.id || usr.id === usuario?.id) return;
    const ok = window.confirm('Deseja desativar/remover "' + usr.nome + '" da equipe?');
    if (!ok) return;

    await supabase.from('usuarios').update({ ativo: false }).eq('id', usr.id);
    await carregarDadosOperacionais(empresa.id);
  }

  // Cálculos da Agenda
  const servicosAgenda = useMemo(() => {
    if (exibirTodosServicos) return servicos;
    return servicos.filter((s) => s.data_agendamento === dataFiltroAgenda);
  }, [servicos, dataFiltroAgenda, exibirTodosServicos]);

  // Cálculos do Financeiro
  const resumoFinanceiro = useMemo(() => {
    const agora = new Date();
    const inicioSemana = new Date(agora);
    inicioSemana.setDate(agora.getDate() - agora.getDay());
    const inicioSemanaISO = inicioSemana.toISOString().split('T')[0];
    const mesAtualPrefix = hojeISO.substring(0, 7);

    const filtrados = servicos.filter((s) => {
      if (filtroPeriodo === 'hoje') return s.data_agendamento === hojeISO;
      if (filtroPeriodo === 'semana') return s.data_agendamento >= inicioSemanaISO;
      if (filtroPeriodo === 'mes') return s.data_agendamento.startsWith(mesAtualPrefix);
      return s.data_agendamento >= dataInicioCustom && s.data_agendamento <= dataFimCustom;
    });

    const concluido = filtrados
      .filter((s) => s.feito)
      .reduce((acc, s) => acc + Number(s.valor), 0);
    const previsto = filtrados
      .filter((s) => !s.feito)
      .reduce((acc, s) => acc + Number(s.valor), 0);

    return {
      totalGeral: concluido + previsto,
      concluido,
      previsto,
      quantidade: filtrados.length,
    };
  }, [servicos, filtroPeriodo, hojeISO, dataInicioCustom, dataFimCustom]);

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

  const preventivasFuturas = useMemo(
    () => preventivasPendentes.filter((p) => p.data_prevista > hojeISO),
    [preventivasPendentes, hojeISO]
  );

  // Tela de Login Mobile
  if (!usuario) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center px-5 py-8">
        <div className="max-w-sm w-full mx-auto bg-white rounded-3xl shadow-lg border border-[#BAE6FD] p-7">
          <div className="flex flex-col items-center text-center mb-6">
            <ClimaControlLogo size={54} subtitle="Operação & Manutenção" />
            <p className="mt-3 text-xs text-slate-500">
              Acesso exclusivo para técnicos e gestores credenciados
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Senha</label>
              <div className="relative">
                <input
                  type={mostrarSenha ? 'text' : 'password'}
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Mostrar ou ocultar senha"
                >
                  {mostrarSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {erroAuth && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                {erroAuth}
              </div>
            )}

            <button
              type="submit"
              disabled={carregando}
              className="w-full rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white font-semibold py-3 text-sm shadow-sm cursor-pointer disabled:opacity-60"
            >
              {carregando ? 'Conectando...' : 'Entrar no App'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const corPrimaria = config?.cor_primaria_custom || '#1D4ED8';
  const ehGestor = usuario.perfil === 'gestor' || usuario.perfil === 'super_admin';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] pb-24 max-w-2xl mx-auto">
      {/* Cabeçalho Compacto sem barra azul excessiva */}
      <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2 sticky top-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          {config?.exibir_logo_topo && empresa?.logo_url ? (
            <img
              src={empresa.logo_url}
              alt={empresa.nome}
              className="w-9 h-9 rounded-lg object-contain border border-slate-200 p-0.5 shrink-0"
            />
          ) : (
            <ClimaControlLogo size={32} showText={false} />
          )}
          <div className="min-w-0">
            <div className="font-bold text-sm text-slate-900 truncate">{empresa?.nome}</div>
            <div className="text-[11px] text-slate-500 truncate">
              {usuario.nome} • {usuario.perfil === 'gestor' ? 'Gestor' : 'Técnico'}
            </div>
          </div>
        </div>

        <button
          onClick={async () => {
            await supabase.auth.signOut();
            setUsuario(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Sair
        </button>
      </header>

      {/* ABA 1: AGENDA */}
      {aba === 'agenda' && (
        <div className="p-4 space-y-4">
          <div className="bg-white rounded-2xl border border-[#BAE6FD] p-3.5 shadow-sm space-y-3 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="w-full sm:flex-1 min-w-0 max-w-full overflow-hidden">
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                  Data da Agenda
                </label>
                <input
                  type="date"
                  value={dataFiltroAgenda}
                  onChange={(e) => {
                    setDataFiltroAgenda(e.target.value);
                    setExibirTodosServicos(false);
                  }}
                  className="w-full max-w-full min-w-0 box-border rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-semibold text-slate-800"
                />
              </div>

              <div className="flex items-center gap-2 sm:pt-5 shrink-0">
                <button
                  type="button"
                  onClick={() => setExibirTodosServicos((prev) => !prev)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    exibirTodosServicos
                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                      : 'bg-slate-50 text-slate-700 border-slate-300'
                  }`}
                >
                  {exibirTodosServicos ? 'Filtrar Data' : 'Ver Todos'}
                </button>
                <button
                  type="button"
                  onClick={() => abrirModalNovoServico()}
                  style={{ backgroundColor: corPrimaria }}
                  className="inline-flex items-center gap-1.5 rounded-xl text-white px-3.5 py-2 text-xs font-semibold shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Serviço
                </button>
              </div>
            </div>
          </div>

          {servicosAgenda.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Nenhum atendimento agendado para {formatarDataBR(dataFiltroAgenda)}.
            </div>
          ) : (
            <div className="space-y-3">
              {servicosAgenda.map((srv) => {
                const links = srv.clientes ? gerarLinksNavegacao(srv.clientes) : null;
                return (
                  <div
                    key={srv.id}
                    className={`bg-white rounded-2xl border p-4 shadow-sm transition ${
                      srv.feito
                        ? 'border-emerald-200 bg-emerald-50/30'
                        : 'border-[#BAE6FD]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#0284C7]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {formatarDataBR(srv.data_agendamento)} •{' '}
                            {srv.hora_agendamento.slice(0, 5)}
                          </span>
                          <span>• {srv.tipo_servico}</span>
                          {srv.periodicidade_preventiva &&
                            srv.periodicidade_preventiva !== 'nenhuma' && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px]">
                                Preventiva {srv.periodicidade_preventiva}
                              </span>
                            )}
                        </div>
                        <h3 className="font-bold text-base text-slate-900 mt-1">
                          {srv.clientes?.nome}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {srv.clientes?.rua}, {srv.clientes?.numero} — {srv.clientes?.bairro}
                        </p>
                        {srv.descricao && (
                          <p className="text-xs text-slate-600 mt-2 bg-slate-50 p-2 rounded-lg">
                            {srv.descricao}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => abrirModalEditarServico(srv)}
                          title="Editar Serviço"
                          className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => alternarStatusServico(srv)}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                            srv.feito
                              ? 'bg-[#16A34A] text-white shadow-sm'
                              : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-[#1D4ED8]'
                          }`}
                        >
                          {srv.feito ? (
                            <>
                              <CheckCircle2 className="w-4 h-4" /> Feito
                            </>
                          ) : (
                            <>
                              <Circle className="w-4 h-4" /> Concluir
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-700">
                        Técnico: {srv.tecnico?.nome || 'Não atribuído'} •{' '}
                        <span className="text-[#1E3A8A]">{formatarMoeda(Number(srv.valor))}</span>
                      </div>

                      {links && (
                        <div className="flex items-center gap-2">
                          <a
                            href={links.googleMaps}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#E0F2FE] text-[#1E3A8A] px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <MapPin className="w-3.5 h-3.5" /> Maps
                          </a>
                          <a
                            href={links.waze}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-100 text-[#0284C7] px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <Navigation className="w-3.5 h-3.5" /> Waze
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ABA 2: CLIENTES & GPS */}
      {aba === 'clientes' && (
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1E3A8A]">
              Clientes ({clientes.length})
            </h2>
            <button
              type="button"
              onClick={abrirModalNovoCliente}
              style={{ backgroundColor: corPrimaria }}
              className="inline-flex items-center gap-1.5 rounded-xl text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Novo Cliente
            </button>
          </div>

          <div className="space-y-3">
            {clientes.map((cli) => {
              const links = gerarLinksNavegacao(cli);
              return (
                <div
                  key={cli.id}
                  className="bg-white rounded-2xl border border-[#BAE6FD] p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900">{cli.nome}</h3>
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1">
                        <Phone className="w-3.5 h-3.5 text-[#0284C7]" />
                        {cli.telefone_whatsapp}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => abrirModalEditarCliente(cli)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        title="Editar Cliente"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirModalNovoServico(cli.id)}
                        className="rounded-xl bg-[#E0F2FE] text-[#1E3A8A] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        + Agendar
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 mt-2">
                    {cli.rua}, {cli.numero}
                    {cli.complemento_referencia ? ' (' + cli.complemento_referencia + ')' : ''} —{' '}
                    {cli.bairro}, {cli.cidade}/{cli.estado}
                  </p>

                  {config?.campos_extras_aparelho && cli.aparelhos_info?.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {cli.aparelhos_info.map((ap, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                        >
                          <Wrench className="w-3 h-3 text-[#1D4ED8]" />
                          {ap.marca} • {ap.btus} ({ap.ambiente})
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      {cli.latitude && cli.longitude
                        ? 'GPS: ' + cli.latitude + ', ' + cli.longitude
                        : 'Rota por endereço'}
                    </span>
                    <div className="flex items-center gap-2">
                      <a
                        href={links.googleMaps}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#E0F2FE] text-[#1E3A8A] px-2.5 py-1 text-xs font-semibold"
                      >
                        <MapPin className="w-3.5 h-3.5" /> Google Maps
                      </a>
                      <a
                        href={links.waze}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-100 text-[#0284C7] px-2.5 py-1 text-xs font-semibold"
                      >
                        <Navigation className="w-3.5 h-3.5" /> Waze
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ABA 3: PREVENTIVA */}
      {aba === 'preventiva' && (
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#1E3A8A]">Manutenção Preventiva</h2>
              <p className="text-xs text-slate-500">
                Ciclos gerados por contratos ou pela conclusão de serviços da Agenda.
              </p>
            </div>
            <span className="rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-xs font-bold">
              {preventivasPendentes.length} pendente(s)
            </span>
          </div>

          {preventivasPendentes.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Nenhuma manutenção preventiva pendente no momento.
            </div>
          ) : (
            <div className="space-y-4">
              {[
                { titulo: 'Atrasadas', lista: preventivasAtrasadas, cor: 'red' },
                { titulo: 'Para Hoje', lista: preventivasHoje, cor: 'amber' },
                { titulo: 'Próximas Programadas', lista: preventivasFuturas, cor: 'blue' },
              ].map((grupo) =>
                grupo.lista.length === 0 ? null : (
                  <div key={grupo.titulo} className="space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      {grupo.titulo} ({grupo.lista.length})
                    </div>
                    {grupo.lista.map((prev) => {
                      const ultimoLog = logsWhatsapp.find((l) => l.manutencao_id === prev.id);
                      const periodicidadeExibir =
                        prev.contratos?.periodicidade || prev.periodicidade || 'trimestral';

                      return (
                        <div
                          key={prev.id}
                          className="bg-white rounded-2xl border border-[#BAE6FD] p-4 shadow-sm space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    grupo.cor === 'red'
                                      ? 'bg-red-100 text-red-700'
                                      : grupo.cor === 'amber'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-blue-100 text-[#1D4ED8]'
                                  }`}
                                >
                                  Prevista: {formatarDataBR(prev.data_prevista)}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                                  {labelPeriodicidade(periodicidadeExibir)}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-sky-50 text-[#0284C7] text-[10px] font-semibold">
                                  {prev.contrato_id ? 'Contrato' : 'Agenda Concluída'}
                                </span>
                              </div>
                              <h3 className="font-bold text-slate-900 mt-1.5">
                                {prev.clientes?.nome}
                              </h3>
                              <p className="text-xs text-slate-500">
                                WhatsApp: {prev.clientes?.telefone_whatsapp || '—'}
                              </p>
                              {prev.observacoes && (
                                <p className="text-xs text-slate-600 mt-1.5 bg-slate-50 p-2 rounded-lg">
                                  {prev.observacoes}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                            <div className="text-[11px] text-slate-500">
                              {ultimoLog
                                ? 'WhatsApp: ' + ultimoLog.status_envio.toUpperCase()
                                : 'Sem envio WhatsApp registrado'}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={enviandoWhatsId === prev.id}
                                onClick={() => dispararWhatsAppPreventiva(prev)}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                              >
                                <Send className="w-3.5 h-3.5" />
                                {enviandoWhatsId === prev.id ? 'Enviando...' : 'WhatsApp'}
                              </button>

                              <button
                                type="button"
                                onClick={() => concluirPreventiva(prev)}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#1D4ED8] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Realizada
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* ABA 4: CONTRATOS */}
      {aba === 'contratos' && (
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#1E3A8A]">
                Contratos Recorrentes ({contratos.length})
              </h2>
              <p className="text-xs text-slate-500">
                Gerencie contratos e agende automaticamente a próxima execução.
              </p>
            </div>
            <button
              type="button"
              onClick={abrirModalNovoContrato}
              style={{ backgroundColor: corPrimaria }}
              className="inline-flex items-center gap-1.5 rounded-xl text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Novo Contrato
            </button>
          </div>

          {contratos.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Nenhum contrato cadastrado ainda.
            </div>
          ) : (
            <div className="space-y-3">
              {contratos.map((ctr) => (
                <div
                  key={ctr.id}
                  className="bg-white rounded-2xl border border-[#BAE6FD] p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            ctr.status === 'ativo'
                              ? 'bg-emerald-100 text-emerald-700'
                              : ctr.status === 'vencido'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {ctr.status.toUpperCase()}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1D4ED8] text-[11px] font-semibold">
                          {labelPeriodicidade(ctr.periodicidade)}
                        </span>
                      </div>
                      <h3 className="font-bold text-slate-900 mt-1.5">{ctr.clientes?.nome}</h3>
                      <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                        <div>
                          Início: {formatarDataBR(ctr.data_inicio)} • Renovação:{' '}
                          {formatarDataBR(ctr.data_renovacao)}
                        </div>
                        <div className="font-semibold text-[#1E3A8A]">
                          Próxima Execução: {formatarDataBR(ctr.proxima_execucao)} •{' '}
                          {formatarMoeda(Number(ctr.valor_recorrente))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => abrirModalEditarContrato(ctr)}
                        className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 text-[#1D4ED8] px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => excluirContrato(ctr)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 text-red-700 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 5: FINANCEIRO */}
      {aba === 'financeiro' && (
        <div className="p-4 space-y-4">
          <div className="bg-white rounded-2xl border border-[#BAE6FD] p-4 shadow-sm space-y-3 overflow-hidden">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] uppercase">
              <TrendingUp className="w-4 h-4" /> Período de Faturamento
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'hoje', label: 'Hoje' },
                  { id: 'semana', label: 'Semana' },
                  { id: 'mes', label: 'Mês' },
                  { id: 'personalizado', label: 'Período' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFiltroPeriodo(item.id)}
                  className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    filtroPeriodo === item.id
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {filtroPeriodo === 'personalizado' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div className="w-full min-w-0 max-w-full overflow-hidden">
                  <label className="block text-[11px] text-slate-500 mb-1">Data Inicial</label>
                  <input
                    type="date"
                    value={dataInicioCustom}
                    onChange={(e) => setDataInicioCustom(e.target.value)}
                    className="w-full max-w-full min-w-0 box-border rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div className="w-full min-w-0 max-w-full overflow-hidden">
                  <label className="block text-[11px] text-slate-500 mb-1">Data Final</label>
                  <input
                    type="date"
                    value={dataFimCustom}
                    onChange={(e) => setDataFimCustom(e.target.value)}
                    className="w-full max-w-full min-w-0 box-border rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div className="bg-gradient-to-r from-[#1E3A8A] to-[#1D4ED8] text-white rounded-2xl p-5 shadow-md">
              <div className="text-xs text-blue-200 font-medium">
                Faturamento Total do Período ({resumoFinanceiro.quantidade} serviços)
              </div>
              <div className="text-3xl font-extrabold mt-1">
                {formatarMoeda(resumoFinanceiro.totalGeral)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl border border-emerald-200 p-4">
                <div className="text-xs font-semibold text-emerald-700">Concluído (Feito)</div>
                <div className="text-lg font-extrabold text-emerald-800 mt-1">
                  {formatarMoeda(resumoFinanceiro.concluido)}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-sky-200 p-4">
                <div className="text-xs font-semibold text-[#0284C7]">Previsto (Pendente)</div>
                <div className="text-lg font-extrabold text-[#1E3A8A] mt-1">
                  {formatarMoeda(resumoFinanceiro.previsto)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 6: VALORES (GESTOR) */}
      {aba === 'valores' && ehGestor && (
        <div className="p-4 space-y-4">
          <div className="bg-white rounded-2xl border border-[#BAE6FD] p-4 shadow-sm">
            <h2 className="text-base font-bold text-[#1E3A8A] mb-1">
              Tabela de Valores Padrão
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Defina os valores sugeridos ao agendar cada tipo de serviço.
            </p>

            <form onSubmit={salvarPrecosPadrao} className="space-y-3">
              {Object.keys(precosEditando).map((tipo) => (
                <div
                  key={tipo}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                >
                  <span className="text-xs font-bold text-slate-800">{tipo}</span>
                  <div className="w-32">
                    <input
                      type="number"
                      step="0.01"
                      value={precosEditando[tipo]?.valor_padrao ?? 0}
                      onChange={(e) =>
                        setPrecosEditando((prev) => ({
                          ...prev,
                          [tipo]: {
                            ativo: true,
                            valor_padrao: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-right font-semibold"
                    />
                  </div>
                </div>
              ))}

              <button
                type="submit"
                disabled={salvandoPrecos}
                className="w-full rounded-xl bg-[#1D4ED8] text-white py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {salvandoPrecos ? 'Salvando...' : 'Salvar Tabela de Valores'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ABA 7: FUNCIONÁRIOS (GESTOR) */}
      {aba === 'funcionarios' && ehGestor && (
        <div className="p-4 space-y-4">
          <div className="bg-white rounded-2xl border border-[#BAE6FD] p-4 shadow-sm">
            <h2 className="text-base font-bold text-[#1E3A8A] mb-3 flex items-center gap-2">
              <UserPlus className="w-4 h-4" /> Adicionar Funcionário
            </h2>
            <form onSubmit={cadastrarFuncionario} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Nome completo"
                value={novoFuncionario.nome}
                onChange={(e) =>
                  setNovoFuncionario({ ...novoFuncionario, nome: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={novoFuncionario.perfil}
                  onChange={(e) =>
                    setNovoFuncionario({
                      ...novoFuncionario,
                      perfil: e.target.value as PerfilUsuario,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="tecnico">Técnico</option>
                  <option value="gestor">Gestor</option>
                </select>
                <input
                  type="text"
                  placeholder="Telefone"
                  value={novoFuncionario.telefone}
                  onChange={(e) =>
                    setNovoFuncionario({ ...novoFuncionario, telefone: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                type="email"
                required
                placeholder="E-mail de acesso"
                value={novoFuncionario.email}
                onChange={(e) =>
                  setNovoFuncionario({ ...novoFuncionario, email: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Senha inicial (mín. 6 caracteres)"
                value={novoFuncionario.senha}
                onChange={(e) =>
                  setNovoFuncionario({ ...novoFuncionario, senha: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={salvandoFuncionario}
                className="w-full rounded-xl bg-[#1D4ED8] text-white py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {salvandoFuncionario ? 'Cadastrando...' : 'Cadastrar na Equipe'}
              </button>
            </form>
          </div>

          <div className="space-y-2.5">
            {tecnicos.map((tec) => (
              <div
                key={tec.id}
                className="bg-white rounded-2xl border border-[#BAE6FD] p-3.5 flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">{tec.nome}</div>
                  <div className="text-xs text-slate-500">
                    {tec.email} • {tec.perfil === 'gestor' ? 'Gestor' : 'Técnico'}
                  </div>
                </div>
                {tec.id !== usuario.id && (
                  <button
                    type="button"
                    onClick={() => removerFuncionario(tec)}
                    className="rounded-xl border border-red-200 bg-red-50 text-red-700 p-2 cursor-pointer"
                    title="Remover acesso"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BARRA DE NAVEGAÇÃO INFERIOR DINÂMICA POR PERFIL */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-2xl mx-auto bg-white border-t border-slate-200 flex items-center justify-around py-2 px-1 z-30 overflow-x-auto">
        {abasPermitidas.includes('agenda') && (
          <button
            type="button"
            onClick={() => setAba('agenda')}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold cursor-pointer ${
              aba === 'agenda' ? 'text-[#1D4ED8]' : 'text-slate-400'
            }`}
          >
            <Calendar className="w-5 h-5" />
            Agenda
          </button>
        )}

        {abasPermitidas.includes('clientes') && (
          <button
            type="button"
            onClick={() => setAba('clientes')}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold cursor-pointer ${
              aba === 'clientes' ? 'text-[#1D4ED8]' : 'text-slate-400'
            }`}
          >
            <Users className="w-5 h-5" />
            Clientes
          </button>
        )}

        {abasPermitidas.includes('preventiva') && (
          <button
            type="button"
            onClick={() => setAba('preventiva')}
            className={`relative flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold cursor-pointer ${
              aba === 'preventiva' ? 'text-[#1D4ED8]' : 'text-slate-400'
            }`}
          >
            <ShieldAlert className="w-5 h-5" />
            Preventiva
            {preventivasPendentes.length > 0 && (
              <span className="absolute -top-0.5 right-1 bg-amber-500 text-white text-[9px] font-extrabold rounded-full px-1.5">
                {preventivasPendentes.length}
              </span>
            )}
          </button>
        )}

        {abasPermitidas.includes('contratos') && (
          <button
            type="button"
            onClick={() => setAba('contratos')}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold cursor-pointer ${
              aba === 'contratos' ? 'text-[#1D4ED8]' : 'text-slate-400'
            }`}
          >
            <FileText className="w-5 h-5" />
            Contratos
          </button>
        )}

        {abasPermitidas.includes('financeiro') && (
          <button
            type="button"
            onClick={() => setAba('financeiro')}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold cursor-pointer ${
              aba === 'financeiro' ? 'text-[#1D4ED8]' : 'text-slate-400'
            }`}
          >
            <DollarSign className="w-5 h-5" />
            Financeiro
          </button>
        )}

        {abasPermitidas.includes('valores') && (
          <button
            type="button"
            onClick={() => setAba('valores')}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold cursor-pointer ${
              aba === 'valores' ? 'text-[#1D4ED8]' : 'text-slate-400'
            }`}
          >
            <Sliders className="w-5 h-5" />
            Valores
          </button>
        )}

        {abasPermitidas.includes('funcionarios') && (
          <button
            type="button"
            onClick={() => setAba('funcionarios')}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-semibold cursor-pointer ${
              aba === 'funcionarios' ? 'text-[#1D4ED8]' : 'text-slate-400'
            }`}
          >
            <Bell className="w-5 h-5" />
            Equipe
          </button>
        )}
      </nav>

      {/* MODAL NOVO / EDITAR CLIENTE */}
      {modalCliente && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 max-h-[90vh] overflow-y-auto shadow-2xl">
            <h3 className="text-base font-bold text-[#1E3A8A] mb-3">
              {clienteEditandoId ? 'Editar Cliente' : 'Cadastrar Cliente'}
            </h3>
            <form onSubmit={salvarCliente} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Nome do Cliente / Empresa"
                value={novoCliente.nome}
                onChange={(e) => setNovoCliente({ ...novoCliente, nome: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="WhatsApp (ex: (62) 99999-0000)"
                value={novoCliente.telefone_whatsapp}
                onChange={(e) =>
                  setNovoCliente({ ...novoCliente, telefone_whatsapp: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Rua / Av."
                  value={novoCliente.rua}
                  onChange={(e) => setNovoCliente({ ...novoCliente, rua: e.target.value })}
                  className="col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Nº"
                  value={novoCliente.numero}
                  onChange={(e) => setNovoCliente({ ...novoCliente, numero: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Bairro"
                  value={novoCliente.bairro}
                  onChange={(e) => setNovoCliente({ ...novoCliente, bairro: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="Cidade"
                  value={novoCliente.cidade}
                  onChange={(e) => setNovoCliente({ ...novoCliente, cidade: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="button"
                onClick={capturarGPSAtual}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#E0F2FE] text-[#1E3A8A] py-2 text-xs font-semibold cursor-pointer"
              >
                <Crosshair className="w-4 h-4" />
                {novoCliente.latitude
                  ? 'GPS Capturado (' + novoCliente.latitude + ', ' + novoCliente.longitude + ')'
                  : 'Capturar Coordenadas GPS Atuais'}
              </button>

              {config?.campos_extras_aparelho && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Marca AC"
                    value={novoCliente.marca_aparelho}
                    onChange={(e) =>
                      setNovoCliente({ ...novoCliente, marca_aparelho: e.target.value })
                    }
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="BTUs"
                    value={novoCliente.btus_aparelho}
                    onChange={(e) =>
                      setNovoCliente({ ...novoCliente, btus_aparelho: e.target.value })
                    }
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Ambiente"
                    value={novoCliente.ambiente_aparelho}
                    onChange={(e) =>
                      setNovoCliente({ ...novoCliente, ambiente_aparelho: e.target.value })
                    }
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalCliente(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#1D4ED8] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                >
                  Salvar Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NOVO / EDITAR SERVIÇO (AGENDA + PERGUNTA PREVENTIVA) */}
      {modalServico && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden">
            <h3 className="text-base font-bold text-[#1E3A8A] mb-3">
              {servicoEditandoId ? 'Editar Serviço' : 'Agendar Serviço'}
            </h3>
            <form onSubmit={salvarServico} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cliente</label>
                <select
                  required
                  value={novoServico.cliente_id}
                  onChange={(e) =>
                    setNovoServico({ ...novoServico, cliente_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Selecione o cliente...</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="w-full min-w-0 max-w-full overflow-hidden">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={novoServico.data_agendamento}
                    onChange={(e) =>
                      setNovoServico({ ...novoServico, data_agendamento: e.target.value })
                    }
                    className="w-full max-w-full min-w-0 box-border rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div className="w-full min-w-0 max-w-full overflow-hidden">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Horário
                  </label>
                  <input
                    type="time"
                    required
                    value={novoServico.hora_agendamento}
                    onChange={(e) =>
                      setNovoServico({ ...novoServico, hora_agendamento: e.target.value })
                    }
                    className="w-full max-w-full min-w-0 box-border rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipo de Serviço
                  </label>
                  <select
                    value={novoServico.tipo_servico}
                    onChange={(e) => {
                      const tipo = e.target.value as TipoServicoHVAC;
                      const sug = precosEditando[tipo]?.valor_padrao;
                      setNovoServico({
                        ...novoServico,
                        tipo_servico: tipo,
                        valor: sug !== undefined ? String(sug.toFixed(2)) : novoServico.valor,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Limpeza">Limpeza</option>
                    <option value="Instalacao">Instalação</option>
                    <option value="Manutencao">Manutenção</option>
                    <option value="Recarga de Gas">Recarga de Gás</option>
                    <option value="Reparo">Reparo</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Valor (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={novoServico.valor}
                    onChange={(e) => setNovoServico({ ...novoServico, valor: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Pergunta sobre próxima preventiva ao concluir */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3">
                <label className="block text-xs font-bold text-[#1E3A8A] mb-1">
                  Manutenção Preventiva (após concluir o serviço)
                </label>
                <select
                  value={novoServico.periodicidade_preventiva}
                  onChange={(e) =>
                    setNovoServico({
                      ...novoServico,
                      periodicidade_preventiva: e.target.value as PeriodicidadePreventivaServico,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="nenhuma">Não gerar preventiva</option>
                  <option value="bimestral">Bimestral (próxima em 2 meses)</option>
                  <option value="trimestral">Trimestral (próxima em 3 meses)</option>
                  <option value="semestral">Semestral (próxima em 6 meses)</option>
                  <option value="anual">Anual (próxima em 12 meses)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  A próxima data só será enviada para a aba Preventiva quando este serviço for
                  marcado como concluído.
                </p>
              </div>

              {config?.modulo_agenda_avancada && tecnicos.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Técnico Responsável
                  </label>
                  <select
                    value={novoServico.tecnico_id}
                    onChange={(e) =>
                      setNovoServico({ ...novoServico, tecnico_id: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Selecionar técnico...</option>
                    {tecnicos.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observações Técnicas
                </label>
                <textarea
                  rows={2}
                  value={novoServico.descricao}
                  onChange={(e) =>
                    setNovoServico({ ...novoServico, descricao: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalServico(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#1D4ED8] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                >
                  {servicoEditandoId ? 'Salvar Alterações' : 'Confirmar Agendamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NOVO / EDITAR CONTRATO + OPÇÃO DE CRIAR PRÓXIMA EXECUÇÃO */}
      {modalContrato && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl max-h-[90vh] overflow-y-auto overflow-x-hidden">
            <h3 className="text-base font-bold text-[#1E3A8A] mb-3">
              {contratoEditandoId ? 'Editar Contrato' : 'Novo Contrato Recorrente'}
            </h3>

            <form onSubmit={salvarContrato} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cliente</label>
                <select
                  required
                  value={formContrato.cliente_id}
                  onChange={(e) =>
                    setFormContrato({ ...formContrato, cliente_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Selecione o cliente...</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Periodicidade
                  </label>
                  <select
                    value={formContrato.periodicidade}
                    onChange={(e) => {
                      const per = e.target.value as PeriodicidadeContrato;
                      setFormContrato({
                        ...formContrato,
                        periodicidade: per,
                        proxima_execucao: adicionarMesesISO(formContrato.data_inicio, per),
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="mensal">Mensal</option>
                    <option value="bimestral">Bimestral</option>
                    <option value="trimestral">Trimestral</option>
                    <option value="semestral">Semestral</option>
                    <option value="anual">Anual</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Valor Recorrente (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formContrato.valor_recorrente}
                    onChange={(e) =>
                      setFormContrato({ ...formContrato, valor_recorrente: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="w-full min-w-0 max-w-full overflow-hidden">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data de Início
                  </label>
                  <input
                    type="date"
                    required
                    value={formContrato.data_inicio}
                    onChange={(e) => {
                      const novaInicio = e.target.value;
                      setFormContrato({
                        ...formContrato,
                        data_inicio: novaInicio,
                        proxima_execucao: adicionarMesesISO(
                          novaInicio,
                          formContrato.periodicidade
                        ),
                      });
                    }}
                    className="w-full max-w-full min-w-0 box-border rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>

                <div className="w-full min-w-0 max-w-full overflow-hidden">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data de Renovação
                  </label>
                  <input
                    type="date"
                    required
                    value={formContrato.data_renovacao}
                    onChange={(e) =>
                      setFormContrato({ ...formContrato, data_renovacao: e.target.value })
                    }
                    className="w-full max-w-full min-w-0 box-border rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="w-full min-w-0 max-w-full overflow-hidden">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Próxima Execução
                  </label>
                  <input
                    type="date"
                    required
                    value={formContrato.proxima_execucao}
                    onChange={(e) =>
                      setFormContrato({ ...formContrato, proxima_execucao: e.target.value })
                    }
                    className="w-full max-w-full min-w-0 box-border rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={formContrato.status}
                    onChange={(e) =>
                      setFormContrato({
                        ...formContrato,
                        status: e.target.value as StatusContrato,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="ativo">Ativo</option>
                    <option value="vencido">Vencido</option>
                    <option value="encerrado">Encerrado</option>
                  </select>
                </div>
              </div>

              {/* Opção de criar próxima execução na Agenda e atualizar Preventiva */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2.5">
                <label className="flex items-start gap-2.5 text-xs font-bold text-[#1E3A8A] cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={formContrato.criar_proxima_execucao_agenda}
                    onChange={(e) =>
                      setFormContrato({
                        ...formContrato,
                        criar_proxima_execucao_agenda: e.target.checked,
                      })
                    }
                  />
                  <span>
                    Criar próxima execução na Agenda e atualizar Preventiva automaticamente
                  </span>
                </label>

                {formContrato.criar_proxima_execucao_agenda && tecnicos.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Técnico para esta execução (opcional)
                    </label>
                    <select
                      value={formContrato.tecnico_id_execucao}
                      onChange={(e) =>
                        setFormContrato({
                          ...formContrato,
                          tecnico_id_execucao: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    >
                      <option value="">Atribuir depois</option>
                      {tecnicos.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observações do Contrato
                </label>
                <textarea
                  rows={2}
                  value={formContrato.observacoes}
                  onChange={(e) =>
                    setFormContrato({ ...formContrato, observacoes: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalContrato(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoContrato}
                  className="rounded-xl bg-[#1D4ED8] text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {salvandoContrato
                    ? 'Salvando...'
                    : contratoEditandoId
                    ? 'Salvar Contrato'
                    : 'Criar Contrato'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}