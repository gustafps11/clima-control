import React, { useEffect, useState } from 'react';
import {
  Building2,
  Users,
  Activity,
  Upload,
  Plus,
  CheckCircle2,
  XCircle,
  Sliders,
  Lock,
  LogOut,
  RefreshCw,
  Edit3,
  X,
} from 'lucide-react';
import {
  supabase,
  createEphemeralAuthClient,
  uploadLogoEmpresaHTTPS,
  testarConexaoHTTPS,
} from '../../shared/supabaseClient';
import { ClimaControlLogo } from '../../shared/ClimaControlLogo';
import {
  Empresa,
  ConfiguracaoAmbiente,
  Usuario,
  LogSincronizacao,
  PerfilUsuario,
  TipoServicoHVAC,
} from '../../shared/types';

type AbaDesktop = 'empresas' | 'usuarios' | 'diagnostico';

type ConfigPrecoServico = {
  ativo: boolean;
  valor_padrao: number;
};

type MapaPrecosServicos = Record<TipoServicoHVAC, ConfigPrecoServico>;

type ConfiguracaoAmbienteEstendida = ConfiguracaoAmbiente & {
  precos_servicos_padrao?: Partial<MapaPrecosServicos> | null;
};

const TIPOS_SERVICO_PADRAO: Array<{
  tipo: TipoServicoHVAC;
  rotulo: string;
  valorInicial: number;
}> = [
  { tipo: 'Limpeza', rotulo: 'Limpeza', valorInicial: 250 },
  { tipo: 'Instalacao', rotulo: 'Instalação', valorInicial: 650 },
  { tipo: 'Manutencao', rotulo: 'Manutenção', valorInicial: 200 },
  { tipo: 'Recarga de Gas', rotulo: 'Recarga de Gás', valorInicial: 220 },
  { tipo: 'Reparo', rotulo: 'Reparo', valorInicial: 180 },
];

function normalizarPrecosServicos(
  raw?: Partial<MapaPrecosServicos> | null
): MapaPrecosServicos {
  const resultado = {} as MapaPrecosServicos;
  for (const item of TIPOS_SERVICO_PADRAO) {
    const atual = raw?.[item.tipo];
    resultado[item.tipo] = {
      ativo: atual?.ativo !== undefined ? Boolean(atual.ativo) : true,
      valor_padrao:
        atual?.valor_padrao !== undefined && !Number.isNaN(Number(atual.valor_padrao))
          ? Number(atual.valor_padrao)
          : item.valorInicial,
    };
  }
  return resultado;
}

export default function DesktopSuperAdminApp() {
  const [sessionUser, setSessionUser] = useState<Usuario | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [emailLogin, setEmailLogin] = useState('admin@climacontrol.com.br');
  const [senhaLogin, setSenhaLogin] = useState('Senha@123');
  const [erroLogin, setErroLogin] = useState('');

  const [abaAtiva, setAbaAtiva] = useState<AbaDesktop>('empresas');
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [configs, setConfigs] = useState<
    Record<string, ConfiguracaoAmbienteEstendida>
  >({});
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [logs, setLogs] = useState<LogSincronizacao[]>([]);

  // Modal / Formulário Empresa
  const [empresaEditando, setEmpresaEditando] =
    useState<Partial<Empresa> | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [salvandoEmpresa, setSalvandoEmpresa] = useState(false);

  // Modal Personalização de Ambiente + Tipos e Valores Padrão
  const [configEditando, setConfigEditando] =
    useState<ConfiguracaoAmbienteEstendida | null>(null);
  const [precosEditando, setPrecosEditando] = useState<MapaPrecosServicos>(
    normalizarPrecosServicos()
  );
  const [empresaConfigTarget, setEmpresaConfigTarget] = useState<Empresa | null>(
    null
  );
  const [salvandoConfig, setSalvandoConfig] = useState(false);

  // Modal Novo Usuário
  const [modalUsuarioAberto, setModalUsuarioAberto] = useState(false);
  const [filtroEmpresaUsuario, setFiltroEmpresaUsuario] =
    useState<string>('todas');
  const [novoUsuario, setNovoUsuario] = useState({
    empresa_id: '',
    nome: '',
    email: '',
    senha: '',
    telefone: '',
    perfil: 'tecnico' as PerfilUsuario,
  });

  // Diagnóstico HTTPS
  const [statusHttps, setStatusHttps] = useState<{
    online: boolean;
    latenciaMs: number;
    protocolo: string;
    endpoint: string;
    erro?: string;
  } | null>(null);

  useEffect(() => {
    verificarSessaoSuperAdmin();
  }, []);

  async function verificarSessaoSuperAdmin() {
    setAuthLoading(true);
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      const { data: perfilData } = await supabase
        .from('usuarios')
        .select('*')
        .eq('id', data.session.user.id)
        .single();

      if (
        perfilData &&
        perfilData.perfil === 'super_admin' &&
        perfilData.ativo
      ) {
        setSessionUser(perfilData);
        await carregarTodosDados();
      } else {
        await supabase.auth.signOut();
        setSessionUser(null);
      }
    }
    setAuthLoading(false);
  }

  async function handleLoginSuperAdmin(e: React.FormEvent) {
    e.preventDefault();
    setErroLogin('');
    setAuthLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailLogin.trim(),
      password: senhaLogin,
    });

    if (error || !data.user) {
      setErroLogin('Credenciais inválidas ou falha de conexão HTTPS.');
      setAuthLoading(false);
      return;
    }

    const { data: perfilData } = await supabase
      .from('usuarios')
      .select('*')
      .eq('id', data.user.id)
      .single();

    if (
      !perfilData ||
      perfilData.perfil !== 'super_admin' ||
      !perfilData.ativo
    ) {
      await supabase.auth.signOut();
      setErroLogin(
        'Acesso restrito: esta aplicação desktop é exclusiva do Super Administrador.'
      );
      setAuthLoading(false);
      return;
    }

    setSessionUser(perfilData);
    await carregarTodosDados();
    setAuthLoading(false);
  }

  async function handleLogoutSuperAdmin() {
    await supabase.auth.signOut();
    setSessionUser(null);
  }

  async function carregarTodosDados() {
    const [resEmp, resCfg, resUsr, resLogs, resHealth] = await Promise.all([
      supabase
        .from('empresas')
        .select('*')
        .order('criado_em', { ascending: false }),
      supabase.from('configuracoes_ambiente').select('*'),
      supabase
        .from('usuarios')
        .select('*, empresas(id, nome)')
        .neq('perfil', 'super_admin')
        .order('criado_em', { ascending: false }),
      supabase
        .from('logs_sincronizacao')
        .select('*, empresas(nome)')
        .order('criado_em', { ascending: false })
        .limit(25),
      testarConexaoHTTPS(),
    ]);

    if (resEmp.data) setEmpresas(resEmp.data as Empresa[]);
    if (resCfg.data) {
      const map: Record<string, ConfiguracaoAmbienteEstendida> = {};
      (resCfg.data as ConfiguracaoAmbienteEstendida[]).forEach((c) => {
        map[c.empresa_id] = c;
      });
      setConfigs(map);
    }
    if (resUsr.data) setUsuarios(resUsr.data as Usuario[]);
    if (resLogs.data) setLogs(resLogs.data as LogSincronizacao[]);
    setStatusHttps(resHealth);
  }

  function abrirModalEmpresa(emp?: Empresa) {
    setLogoFile(null);
    if (emp) {
      setEmpresaEditando({ ...emp });
      setLogoPreview(emp.logo_url);
    } else {
      setEmpresaEditando({
        nome: '',
        cnpj: '',
        email_contato: '',
        telefone: '',
        ativo: true,
        logo_url: null,
      });
      setLogoPreview(null);
    }
  }

  function handleSelecionarLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  async function salvarEmpresa(e: React.FormEvent) {
    e.preventDefault();
    if (!empresaEditando?.nome || !empresaEditando?.cnpj) return;
    setSalvandoEmpresa(true);

    try {
      let empresaId = empresaEditando.id;
      let finalLogoUrl = empresaEditando.logo_url || null;

      if (!empresaId) {
        const { data: criada, error } = await supabase
          .from('empresas')
          .insert({
            nome: empresaEditando.nome,
            cnpj: empresaEditando.cnpj,
            email_contato: empresaEditando.email_contato || null,
            telefone: empresaEditando.telefone || null,
            ativo: empresaEditando.ativo ?? true,
          })
          .select()
          .single();

        if (error || !criada) throw error;
        empresaId = criada.id;
      }

      if (logoFile && empresaId) {
        finalLogoUrl = await uploadLogoEmpresaHTTPS(empresaId, logoFile);
      }

      await supabase
        .from('empresas')
        .update({
          nome: empresaEditando.nome,
          cnpj: empresaEditando.cnpj,
          email_contato: empresaEditando.email_contato || null,
          telefone: empresaEditando.telefone || null,
          ativo: empresaEditando.ativo ?? true,
          logo_url: finalLogoUrl,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', empresaId);

      await supabase.from('logs_sincronizacao').insert({
        empresa_id: empresaId,
        evento: `Empresa "${empresaEditando.nome}" atualizada pelo Super Admin`,
        status_http: 200,
        latencia_ms: 42,
      });

      setEmpresaEditando(null);
      await carregarTodosDados();
    } catch (err: any) {
      alert(`Erro ao salvar empresa: ${err.message}`);
    } finally {
      setSalvandoEmpresa(false);
    }
  }

  async function alternarStatusEmpresa(emp: Empresa) {
    await supabase
      .from('empresas')
      .update({ ativo: !emp.ativo, atualizado_em: new Date().toISOString() })
      .eq('id', emp.id);
    await carregarTodosDados();
  }

  function abrirModalConfigAmbiente(emp: Empresa) {
    const cfgAtual = configs[emp.id];
    setEmpresaConfigTarget(emp);
    if (cfgAtual) {
      setConfigEditando({ ...cfgAtual });
      setPrecosEditando(normalizarPrecosServicos(cfgAtual.precos_servicos_padrao));
    } else {
      setConfigEditando(null);
      setPrecosEditando(normalizarPrecosServicos());
    }
  }

  function atualizarPrecoServico(
    tipo: TipoServicoHVAC,
    patch: Partial<ConfigPrecoServico>
  ) {
    setPrecosEditando((prev) => ({
      ...prev,
      [tipo]: {
        ...prev[tipo],
        ...patch,
      },
    }));
  }

  async function salvarConfigAmbiente(e: React.FormEvent) {
    e.preventDefault();
    if (!configEditando) return;
    setSalvandoConfig(true);

    try {
      const { error } = await supabase
        .from('configuracoes_ambiente')
        .update({
          modulo_financeiro_detalhado:
            configEditando.modulo_financeiro_detalhado,
          modulo_agenda_avancada: configEditando.modulo_agenda_avancada,
          campos_extras_aparelho: configEditando.campos_extras_aparelho,
          cor_primaria_custom: configEditando.cor_primaria_custom,
          exibir_logo_topo: configEditando.exibir_logo_topo,
          subtitulo_app: configEditando.subtitulo_app,
          precos_servicos_padrao: precosEditando,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', configEditando.id);

      if (error) {
        alert(`Erro ao salvar configurações: ${error.message}`);
        return;
      }

      await supabase.from('logs_sincronizacao').insert({
        empresa_id: configEditando.empresa_id,
        evento:
          'Tipos de serviços, valores padrão e ambiente mobile sincronizados via HTTPS',
        status_http: 200,
        latencia_ms: 29,
      });

      setConfigEditando(null);
      setEmpresaConfigTarget(null);
      await carregarTodosDados();
    } finally {
      setSalvandoConfig(false);
    }
  }

  async function criarUsuarioEmpresa(e: React.FormEvent) {
    e.preventDefault();
    if (!novoUsuario.empresa_id || !novoUsuario.email || !novoUsuario.senha)
      return;

    const ephemeral = createEphemeralAuthClient();
    const { data: signUpData, error: signUpError } = await ephemeral.auth.signUp(
      {
        email: novoUsuario.email.trim(),
        password: novoUsuario.senha,
        options: { data: { nome: novoUsuario.nome } },
      }
    );

    if (signUpError || !signUpData.user) {
      alert(`Erro ao criar credencial HTTPS: ${signUpError?.message}`);
      return;
    }

    const { error: insertError } = await supabase.from('usuarios').insert({
      id: signUpData.user.id,
      empresa_id: novoUsuario.empresa_id,
      nome: novoUsuario.nome,
      email: novoUsuario.email.trim(),
      perfil: novoUsuario.perfil,
      telefone: novoUsuario.telefone || null,
      ativo: true,
    });

    if (insertError) {
      alert(`Erro ao vincular usuário à empresa: ${insertError.message}`);
      return;
    }

    await supabase.from('logs_sincronizacao').insert({
      empresa_id: novoUsuario.empresa_id,
      evento: `Usuário "${novoUsuario.nome}" (${novoUsuario.perfil}) criado via HTTPS`,
      status_http: 201,
      latencia_ms: 48,
    });

    setModalUsuarioAberto(false);
    setNovoUsuario({
      empresa_id: '',
      nome: '',
      email: '',
      senha: '',
      telefone: '',
      perfil: 'tecnico',
    });
    await carregarTodosDados();
  }

  async function alternarStatusUsuario(usr: Usuario) {
    await supabase
      .from('usuarios')
      .update({ ativo: !usr.ativo })
      .eq('id', usr.id);
    await carregarTodosDados();
  }

  if (!sessionUser) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#BAE6FD] p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <ClimaControlLogo
              size={58}
              subtitle="Console Desktop Super Admin"
            />
            <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-semibold">
              <Lock className="w-3.5 h-3.5" /> Conexão Criptografada HTTPS / RLS
              Ativo
            </div>
          </div>

          <form onSubmit={handleLoginSuperAdmin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                E-mail do Super Administrador
              </label>
              <input
                type="email"
                required
                value={emailLogin}
                onChange={(e) => setEmailLogin(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#E0F2FE] outline-none text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                Senha de Acesso
              </label>
              <input
                type="password"
                required
                value={senhaLogin}
                onChange={(e) => setSenhaLogin(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#E0F2FE] outline-none text-slate-800"
              />
            </div>

            {erroLogin && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                {erroLogin}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white font-semibold shadow-sm transition cursor-pointer"
            >
              {authLoading ? 'Autenticando via HTTPS...' : 'Entrar no Painel Master'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const usuariosFiltrados =
    filtroEmpresaUsuario === 'todas'
      ? usuarios
      : usuarios.filter((u) => u.empresa_id === filtroEmpresaUsuario);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex text-slate-800">
      <aside className="w-72 bg-[#1E3A8A] text-white flex flex-col justify-between p-5 shrink-0">
        <div>
          <div className="pb-6 border-b border-blue-800">
            <ClimaControlLogo size={42} inverted subtitle="Super Admin Desktop" />
          </div>

          <nav className="mt-6 space-y-1.5">
            <button
              type="button"
              onClick={() => setAbaAtiva('empresas')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition cursor-pointer ${
                abaAtiva === 'empresas'
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-blue-100 hover:bg-blue-800/60'
              }`}
            >
              <Building2 className="w-4 h-4" /> Empresas & Ambientes
            </button>

            <button
              type="button"
              onClick={() => setAbaAtiva('usuarios')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition cursor-pointer ${
                abaAtiva === 'usuarios'
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-blue-100 hover:bg-blue-800/60'
              }`}
            >
              <Users className="w-4 h-4" /> Usuários por Empresa
            </button>

            <button
              type="button"
              onClick={() => setAbaAtiva('diagnostico')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition cursor-pointer ${
                abaAtiva === 'diagnostico'
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-blue-100 hover:bg-blue-800/60'
              }`}
            >
              <Activity className="w-4 h-4" /> Diagnóstico HTTPS & Logs
            </button>
          </nav>
        </div>

        <div className="pt-4 border-t border-blue-800">
          <div className="text-xs text-blue-200 truncate">
            {sessionUser.nome}
          </div>
          <div className="text-[11px] text-blue-300 truncate mb-3">
            {sessionUser.email}
          </div>
          <button
            type="button"
            onClick={handleLogoutSuperAdmin}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-blue-900/70 hover:bg-blue-900 text-xs font-semibold text-blue-100 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sair do Console
          </button>
        </div>
      </aside>

      <main className="flex-1 p-8 overflow-y-auto">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                {abaAtiva === 'empresas' &&
                  'Empresas Cadastradas & Configuração de Ambiente'}
                {abaAtiva === 'usuarios' && 'Gestão de Usuários por Empresa'}
                {abaAtiva === 'diagnostico' &&
                  'Diagnóstico HTTPS & Auditoria de Sincronização'}
              </h1>
              <p className="text-sm text-slate-500">
                Controle centralizado multi-tenant com isolamento de dados por
                empresa.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={carregarTodosDados}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Atualizar
              </button>

              {abaAtiva === 'empresas' && (
                <button
                  type="button"
                  onClick={() => abrirModalEmpresa()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Nova Empresa
                </button>
              )}

              {abaAtiva === 'usuarios' && (
                <button
                  type="button"
                  onClick={() => {
                    setNovoUsuario((prev) => ({
                      ...prev,
                      empresa_id: empresas[0]?.id || '',
                    }));
                    setModalUsuarioAberto(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1E3A8A] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Novo Usuário
                </button>
              )}
            </div>
          </div>

          {abaAtiva === 'empresas' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {empresas.map((emp) => {
                const cfg = configs[emp.id];
                const precos = normalizarPrecosServicos(
                  cfg?.precos_servicos_padrao
                );
                const ativosCount = Object.values(precos).filter(
                  (p) => p.ativo
                ).length;

                return (
                  <div
                    key={emp.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {emp.logo_url ? (
                          <img
                            src={emp.logo_url}
                            alt={emp.nome}
                            className="w-12 h-12 rounded-xl object-contain bg-slate-50 border border-slate-200 p-1 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#1E3A8A] flex items-center justify-center shrink-0">
                            <Building2 className="w-6 h-6" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <h2 className="font-bold text-slate-900 truncate">
                            {emp.nome}
                          </h2>
                          <p className="text-xs text-slate-500">
                            CNPJ: {emp.cnpj}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {ativosCount} tipos de serviços ativos
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          emp.ativo
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {emp.ativo ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Ativa
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" /> Suspensa
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => abrirModalEmpresa(emp)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Editar Empresa
                        </button>

                        <button
                          type="button"
                          onClick={() => abrirModalConfigAmbiente(emp)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-[#1E3A8A] cursor-pointer"
                        >
                          <Sliders className="w-3.5 h-3.5" /> Ambiente & Serviços
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => alternarStatusEmpresa(emp)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        {emp.ativo ? 'Suspender' : 'Ativar'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {abaAtiva === 'usuarios' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <select
                  value={filtroEmpresaUsuario}
                  onChange={(e) => setFiltroEmpresaUsuario(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  <option value="todas">Todas as empresas</option>
                  {empresas.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="divide-y divide-slate-100">
                {usuariosFiltrados.map((usr) => (
                  <div
                    key={usr.id}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {usr.nome}{' '}
                        <span className="ml-2 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold uppercase">
                          {usr.perfil}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {usr.email} • {usr.empresas?.nome || 'Empresa'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => alternarStatusUsuario(usr)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        usr.ativo
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {usr.ativo ? 'Ativo' : 'Inativo'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {abaAtiva === 'diagnostico' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="text-sm font-bold text-slate-900">
                  Status da Conexão Supabase
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {statusHttps?.online
                    ? `Online (${statusHttps.protocolo}) • Latência: ${statusHttps.latenciaMs} ms`
                    : `Offline ou erro: ${statusHttps?.erro || 'Verifique a conexão'}`}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
                <div className="text-sm font-bold text-slate-900 mb-2">
                  Últimos Logs de Sincronização
                </div>
                {logs.map((lg) => (
                  <div
                    key={lg.id}
                    className="text-xs text-slate-600 py-1.5 border-b border-slate-100 last:border-0 flex items-center justify-between gap-2"
                  >
                    <span>
                      <strong>{lg.empresas?.nome || 'Sistema'}:</strong>{' '}
                      {lg.evento}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      HTTP {lg.status_http}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Modal Cadastro / Edição de Empresa */}
      {empresaEditando && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={salvarEmpresa}
            className="w-full max-w-lg bg-white rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {empresaEditando.id ? 'Editar Empresa' : 'Nova Empresa'}
              </h3>
              <button
                type="button"
                onClick={() => setEmpresaEditando(null)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Nome da Empresa"
                value={empresaEditando.nome || ''}
                onChange={(e) =>
                  setEmpresaEditando({
                    ...empresaEditando,
                    nome: e.target.value,
                  })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="CNPJ"
                value={empresaEditando.cnpj || ''}
                onChange={(e) =>
                  setEmpresaEditando({
                    ...empresaEditando,
                    cnpj: e.target.value,
                  })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="email"
                placeholder="E-mail de contato"
                value={empresaEditando.email_contato || ''}
                onChange={(e) =>
                  setEmpresaEditando({
                    ...empresaEditando,
                    email_contato: e.target.value,
                  })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Telefone"
                value={empresaEditando.telefone || ''}
                onChange={(e) =>
                  setEmpresaEditando({
                    ...empresaEditando,
                    telefone: e.target.value,
                  })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-4">
              {logoPreview && (
                <img
                  src={logoPreview}
                  alt="Prévia da logo"
                  className="w-14 h-14 rounded-xl object-contain border border-slate-200 p-1 bg-slate-50"
                />
              )}
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4" /> Enviar Logo da Empresa
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleSelecionarLogo}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEmpresaEditando(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvandoEmpresa}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#1E3A8A] text-white disabled:opacity-50 cursor-pointer"
              >
                {salvandoEmpresa ? 'Salvando...' : 'Salvar Empresa'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Personalização da Empresa + Tipos de Serviços e Valores Padrão */}
      {empresaConfigTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={salvarConfigAmbiente}
            className="w-full max-w-xl bg-white rounded-2xl p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Configurar Empresa — {empresaConfigTarget.nome}
                </h3>
                <p className="text-xs text-slate-500">
                  Defina aparência, módulos, tipos de serviços ativos e valor
                  padrão de cada serviço.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfigEditando(null);
                  setEmpresaConfigTarget(null);
                }}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!configEditando ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800">
                Configuração de ambiente não encontrada para esta empresa em{' '}
                <code>configuracoes_ambiente</code>.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cor Primária do Topo
                    </label>
                    <input
                      type="color"
                      value={configEditando.cor_primaria_custom || '#1E3A8A'}
                      onChange={(e) =>
                        setConfigEditando({
                          ...configEditando,
                          cor_primaria_custom: e.target.value,
                        })
                      }
                      className="h-10 w-full rounded-xl border border-slate-300 px-1 py-1 bg-white cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Subtítulo do App
                    </label>
                    <input
                      type="text"
                      value={configEditando.subtitulo_app || ''}
                      onChange={(e) =>
                        setConfigEditando({
                          ...configEditando,
                          subtitulo_app: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={configEditando.exibir_logo_topo !== false}
                      onChange={(e) =>
                        setConfigEditando({
                          ...configEditando,
                          exibir_logo_topo: e.target.checked,
                        })
                      }
                    />
                    Exibir logo no topo
                  </label>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        configEditando.modulo_financeiro_detalhado !== false
                      }
                      onChange={(e) =>
                        setConfigEditando({
                          ...configEditando,
                          modulo_financeiro_detalhado: e.target.checked,
                        })
                      }
                    />
                    Módulo Financeiro ativo
                  </label>
                </div>

                {/* Tipos de Serviços e Valores Padrão */}
                <div className="border-t border-slate-200 pt-4 space-y-2.5">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      Tipos de Serviços e Valores Padrão (R$)
                    </h4>
                    <p className="text-xs text-slate-500">
                      Marque quais serviços a empresa oferece e informe o valor
                      padrão sugerido ao criar um serviço no app.
                    </p>
                  </div>

                  <div className="space-y-2">
                    {TIPOS_SERVICO_PADRAO.map((item) => {
                      const entry = precosEditando[item.tipo];
                      return (
                        <div
                          key={item.tipo}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
                        >
                          <label className="flex items-center gap-2.5 text-xs font-bold text-slate-800 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={entry.ativo}
                              onChange={(e) =>
                                atualizarPrecoServico(item.tipo, {
                                  ativo: e.target.checked,
                                })
                              }
                              className="w-4 h-4 rounded border-slate-300 text-[#1E3A8A]"
                            />
                            <span>{item.rotulo}</span>
                          </label>

                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-500">
                              R$
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              disabled={!entry.ativo}
                              value={entry.valor_padrao}
                              onChange={(e) =>
                                atualizarPrecoServico(item.tipo, {
                                  valor_padrao: parseFloat(e.target.value) || 0,
                                })
                              }
                              className="w-28 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 disabled:opacity-40"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfigEditando(null);
                      setEmpresaConfigTarget(null);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={salvandoConfig}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#1E3A8A] text-white disabled:opacity-50 cursor-pointer"
                  >
                    {salvandoConfig ? 'Salvando...' : 'Salvar Configurações'}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {/* Modal Novo Usuário */}
      {modalUsuarioAberto && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={criarUsuarioEmpresa}
            className="w-full max-w-md bg-white rounded-2xl p-6 space-y-3.5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Novo Usuário da Empresa
              </h3>
              <button
                type="button"
                onClick={() => setModalUsuarioAberto(false)}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <select
              required
              value={novoUsuario.empresa_id}
              onChange={(e) =>
                setNovoUsuario({ ...novoUsuario, empresa_id: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Selecione a empresa</option>
              {empresas.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nome}
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              placeholder="Nome completo"
              value={novoUsuario.nome}
              onChange={(e) =>
                setNovoUsuario({ ...novoUsuario, nome: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <input
              type="email"
              required
              placeholder="E-mail"
              value={novoUsuario.email}
              onChange={(e) =>
                setNovoUsuario({ ...novoUsuario, email: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <input
              type="password"
              required
              minLength={6}
              placeholder="Senha inicial"
              value={novoUsuario.senha}
              onChange={(e) =>
                setNovoUsuario({ ...novoUsuario, senha: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <select
              value={novoUsuario.perfil}
              onChange={(e) =>
                setNovoUsuario({
                  ...novoUsuario,
                  perfil: e.target.value as PerfilUsuario,
                })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="tecnico">Técnico</option>
              <option value="gestor">Gestor</option>
            </select>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalUsuarioAberto(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#1E3A8A] text-white cursor-pointer"
              >
                Criar Usuário
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}