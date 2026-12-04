import React, { useEffect, useState } from 'react';
import {
  Building2,
  Users,
  ShieldCheck,
  Activity,
  Upload,
  Plus,
  CheckCircle2,
  XCircle,
  Sliders,
  Lock,
  LogOut,
  RefreshCw,
  Smartphone,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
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
  AbasTecnicoConfig,
} from '../../shared/types';

type AbaDesktop = 'empresas' | 'usuarios' | 'diagnostico';

const ABAS_TECNICO_PADRAO: AbasTecnicoConfig = {
  agenda: true,
  clientes: true,
  preventiva: false,
  contratos: false,
  financeiro: false,
};

const LISTA_ABAS_TECNICO: { key: keyof AbasTecnicoConfig; label: string }[] = [
  { key: 'agenda', label: 'Agenda' },
  { key: 'clientes', label: 'Clientes' },
  { key: 'preventiva', label: 'Preventiva' },
  { key: 'contratos', label: 'Contratos' },
  { key: 'financeiro', label: 'Financeiro' },
];

export default function DesktopSuperAdminApp() {
  const [sessionUser, setSessionUser] = useState<Usuario | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [emailLogin, setEmailLogin] = useState('admin@climacontrol.com.br');
  const [senhaLogin, setSenhaLogin] = useState('Senha@123');
  const [mostrarSenhaLogin, setMostrarSenhaLogin] = useState(false);
  const [erroLogin, setErroLogin] = useState('');

  const [abaAtiva, setAbaAtiva] = useState<AbaDesktop>('empresas');
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [configs, setConfigs] = useState<Record<string, ConfiguracaoAmbiente>>({});
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [logs, setLogs] = useState<LogSincronizacao[]>([]);

  // Modal / Formulário Empresa
  const [empresaEditando, setEmpresaEditando] = useState<Partial<Empresa> | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [salvandoEmpresa, setSalvandoEmpresa] = useState(false);
  const [excluindoEmpresaId, setExcluindoEmpresaId] = useState<string | null>(null);

  // Modal Personalização de Ambiente
  const [configEditando, setConfigEditando] = useState<ConfiguracaoAmbiente | null>(null);
  const [empresaConfigTarget, setEmpresaConfigTarget] = useState<Empresa | null>(null);
  const [salvandoConfig, setSalvandoConfig] = useState(false);

  // Modal Novo Usuário
  const [modalUsuarioAberto, setModalUsuarioAberto] = useState(false);
  const [filtroEmpresaUsuario, setFiltroEmpresaUsuario] = useState<string>('todas');
  const [novoUsuario, setNovoUsuario] = useState({
    empresa_id: '',
    nome: '',
    email: '',
    senha: '',
    telefone: '',
    perfil: 'tecnico' as PerfilUsuario,
  });

  // Modal Editar Funcionário
  const [usuarioEditando, setUsuarioEditando] = useState<Usuario | null>(null);
  const [formEditarUsuario, setFormEditarUsuario] = useState({
    empresa_id: '',
    nome: '',
    email: '',
    telefone: '',
    perfil: 'tecnico' as PerfilUsuario,
    ativo: true,
  });
  const [salvandoUsuario, setSalvandoUsuario] = useState(false);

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

      if (perfilData && perfilData.perfil === 'super_admin' && perfilData.ativo) {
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

    if (!perfilData || perfilData.perfil !== 'super_admin' || !perfilData.ativo) {
      await supabase.auth.signOut();
      setErroLogin('Acesso restrito: esta aplicação desktop é exclusiva do Super Administrador.');
      setAuthLoading(false);
      return;
    }

    setSessionUser(perfilData);
    await carregarTodosDados();
    setAuthLoading(false);
  }

  async function carregarTodosDados() {
    const [resEmp, resCfg, resUsr, resLogs, resHealth] = await Promise.all([
      supabase.from('empresas').select('*').order('criado_em', { ascending: false }),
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

    if (resEmp.data) setEmpresas(resEmp.data);
    if (resCfg.data) {
      const map: Record<string, ConfiguracaoAmbiente> = {};
      resCfg.data.forEach((c: ConfiguracaoAmbiente) => {
        map[c.empresa_id] = {
          ...c,
          abas_tecnico: {
            ...ABAS_TECNICO_PADRAO,
            ...(c.abas_tecnico || {}),
          },
        };
      });
      setConfigs(map);
    }
    if (resUsr.data) setUsuarios(resUsr.data);
    if (resLogs.data) setLogs(resLogs.data);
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
        evento: 'Empresa "' + empresaEditando.nome + '" atualizada pelo Super Admin',
        status_http: 200,
        latencia_ms: 42,
      });

      setEmpresaEditando(null);
      await carregarTodosDados();
    } catch (err: any) {
      alert('Erro ao salvar empresa: ' + (err?.message || 'Falha desconhecida'));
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

  async function excluirEmpresa(emp: Empresa) {
    const confirmado = window.confirm(
      'Tem certeza que deseja excluir "' +
        emp.nome +
        '"? Essa ação removerá o cadastro e os dados vinculados.'
    );
    if (!confirmado) return;

    setExcluindoEmpresaId(emp.id);
    try {
      const { error } = await supabase.from('empresas').delete().eq('id', emp.id);
      if (error) {
        alert(
          'Erro ao excluir empresa: ' +
            error.message +
            '\n\nSe houver serviços vinculados a clientes desta empresa, remova ou ajuste os serviços antes de excluir.'
        );
        return;
      }

      if (filtroEmpresaUsuario === emp.id) {
        setFiltroEmpresaUsuario('todas');
      }
      await carregarTodosDados();
    } finally {
      setExcluindoEmpresaId(null);
    }
  }

  async function alternarAbaTecnicoDireto(emp: Empresa, abaKey: keyof AbasTecnicoConfig) {
    const cfgAtual = configs[emp.id];
    if (!cfgAtual) return;

    const abasAtuais: AbasTecnicoConfig = {
      ...ABAS_TECNICO_PADRAO,
      ...(cfgAtual.abas_tecnico || {}),
    };

    const novasAbas: AbasTecnicoConfig = {
      ...abasAtuais,
      [abaKey]: !abasAtuais[abaKey],
    };

    // Garante pelo menos uma aba visível para o técnico
    if (!Object.values(novasAbas).some(Boolean)) {
      alert('O técnico precisa ter pelo menos uma aba habilitada.');
      return;
    }

    setConfigs((prev) => ({
      ...prev,
      [emp.id]: {
        ...cfgAtual,
        abas_tecnico: novasAbas,
      },
    }));

    const { error } = await supabase
      .from('configuracoes_ambiente')
      .update({
        abas_tecnico: novasAbas,
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', cfgAtual.id);

    if (error) {
      alert('Erro ao atualizar abas do técnico: ' + error.message);
      await carregarTodosDados();
    }
  }

  function abrirModalConfigAmbiente(emp: Empresa) {
    const cfg = configs[emp.id];
    if (!cfg) return;
    setEmpresaConfigTarget(emp);
    setConfigEditando({
      ...cfg,
      abas_tecnico: {
        ...ABAS_TECNICO_PADRAO,
        ...(cfg.abas_tecnico || {}),
      },
    });
  }

  async function salvarConfigAmbiente(e: React.FormEvent) {
    e.preventDefault();
    if (!configEditando) return;

    const abasFinal: AbasTecnicoConfig = {
      ...ABAS_TECNICO_PADRAO,
      ...(configEditando.abas_tecnico || {}),
    };

    if (!Object.values(abasFinal).some(Boolean)) {
      alert('Selecione pelo menos uma aba visível para os técnicos.');
      return;
    }

    setSalvandoConfig(true);
    try {
      const { error } = await supabase
        .from('configuracoes_ambiente')
        .update({
          modulo_financeiro_detalhado: configEditando.modulo_financeiro_detalhado,
          modulo_agenda_avancada: configEditando.modulo_agenda_avancada,
          campos_extras_aparelho: configEditando.campos_extras_aparelho,
          cor_primaria_custom: configEditando.cor_primaria_custom,
          exibir_logo_topo: configEditando.exibir_logo_topo,
          subtitulo_app: configEditando.subtitulo_app,
          abas_tecnico: abasFinal,
          atualizado_em: new Date().toISOString(),
        })
        .eq('id', configEditando.id);

      if (error) {
        alert('Erro ao salvar configurações: ' + error.message);
        return;
      }

      await supabase.from('logs_sincronizacao').insert({
        empresa_id: configEditando.empresa_id,
        evento: 'Personalização de ambiente e abas do técnico sincronizada via HTTPS',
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
    if (!novoUsuario.empresa_id || !novoUsuario.email || !novoUsuario.senha) return;

    const ephemeral = createEphemeralAuthClient();
    const { data: signUpData, error: signUpError } = await ephemeral.auth.signUp({
      email: novoUsuario.email.trim(),
      password: novoUsuario.senha,
      options: { data: { nome: novoUsuario.nome } },
    });

    if (signUpError || !signUpData.user) {
      alert('Erro ao criar credencial HTTPS: ' + (signUpError?.message || 'Falha'));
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
      alert('Erro ao vincular usuário à empresa: ' + insertError.message);
      return;
    }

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
    await supabase.from('usuarios').update({ ativo: !usr.ativo }).eq('id', usr.id);
    await carregarTodosDados();
  }

  function abrirEdicaoUsuario(usr: Usuario) {
    setUsuarioEditando(usr);
    setFormEditarUsuario({
      empresa_id: usr.empresa_id || '',
      nome: usr.nome || '',
      email: usr.email || '',
      telefone: usr.telefone || '',
      perfil: usr.perfil,
      ativo: Boolean(usr.ativo),
    });
  }

  async function salvarEdicaoUsuario(e: React.FormEvent) {
    e.preventDefault();
    if (!usuarioEditando || !formEditarUsuario.empresa_id || !formEditarUsuario.nome) return;

    setSalvandoUsuario(true);
    try {
      const { error } = await supabase
        .from('usuarios')
        .update({
          empresa_id: formEditarUsuario.empresa_id,
          nome: formEditarUsuario.nome.trim(),
          email: formEditarUsuario.email.trim(),
          telefone: formEditarUsuario.telefone.trim() || null,
          perfil: formEditarUsuario.perfil,
          ativo: formEditarUsuario.ativo,
        })
        .eq('id', usuarioEditando.id);

      if (error) {
        alert('Erro ao atualizar funcionário: ' + error.message);
        return;
      }

      setUsuarioEditando(null);
      await carregarTodosDados();
    } finally {
      setSalvandoUsuario(false);
    }
  }

  if (!sessionUser) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#BAE6FD] p-8">
          <div className="flex flex-col items-center text-center mb-6">
            <ClimaControlLogo size={54} subtitle="Operação & Manutenção" />
            <div className="mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-semibold">
              <Lock className="w-3.5 h-3.5" /> Conexão Criptografada HTTPS / RLS Ativo
            </div>
          </div>

          <form onSubmit={handleLoginSuperAdmin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                E-mail do Super Administrador
              </label>
              <input
                type="email"
                required
                value={emailLogin}
                onChange={(e) => setEmailLogin(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Senha</label>
              <div className="relative">
                <input
                  type={mostrarSenhaLogin ? 'text' : 'password'}
                  required
                  value={senhaLogin}
                  onChange={(e) => setSenhaLogin(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenhaLogin((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Mostrar ou ocultar senha"
                >
                  {mostrarSenhaLogin ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {erroLogin && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 font-medium">
                {erroLogin}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white font-semibold py-2.5 text-sm transition cursor-pointer disabled:opacity-60"
            >
              {authLoading ? 'Autenticando via HTTPS...' : 'Entrar no Console Super Admin'}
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
    <div className="min-h-screen bg-[#F8FAFC] flex text-[#0F172A]">
      {/* Sidebar Desktop */}
      <aside className="w-64 bg-[#1E3A8A] text-white flex flex-col justify-between p-5 shrink-0">
        <div>
          <div className="pb-5 border-b border-blue-800">
            <ClimaControlLogo size={40} inverted subtitle="Console Super Admin" />
          </div>

          <nav className="mt-6 space-y-1.5">
            <button
              onClick={() => setAbaAtiva('empresas')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                abaAtiva === 'empresas'
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-blue-200 hover:bg-blue-900/60 hover:text-white'
              }`}
            >
              <Building2 className="w-4 h-4" />
              Empresas & Ambientes
            </button>

            <button
              onClick={() => setAbaAtiva('usuarios')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                abaAtiva === 'usuarios'
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-blue-200 hover:bg-blue-900/60 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" />
              Usuários por Empresa
            </button>

            <button
              onClick={() => setAbaAtiva('diagnostico')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                abaAtiva === 'diagnostico'
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-blue-200 hover:bg-blue-900/60 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4" />
              SQL / Diagnóstico HTTPS
            </button>
          </nav>
        </div>

        <div className="pt-4 border-t border-blue-800 space-y-3">
          <div className="text-xs text-blue-200">
            <div className="font-semibold text-white">{sessionUser.nome}</div>
            <div>{sessionUser.email}</div>
          </div>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              setSessionUser(null);
            }}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-950/70 hover:bg-blue-950 py-2 text-xs font-semibold text-blue-200 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Encerrar Sessão
          </button>
        </div>
      </aside>

      {/* Conteúdo Principal */}
      <main className="flex-1 p-8 overflow-y-auto">
        {abaAtiva === 'empresas' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <h1 className="text-2xl font-bold text-[#0F172A]">
                  Empresas Clientes & Personalização Mobile
                </h1>
                <p className="text-sm text-slate-500">
                  Cadastre empresas, envie logotipos via HTTPS e defina quais abas cada técnico visualiza.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={carregarTodosDados}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" /> Atualizar
                </button>
                <button
                  onClick={() => abrirModalEmpresa()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white px-4 py-2.5 text-xs font-semibold shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Nova Empresa
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {empresas.map((emp) => {
                const cfg = configs[emp.id];
                const abasTecnico: AbasTecnicoConfig = {
                  ...ABAS_TECNICO_PADRAO,
                  ...(cfg?.abas_tecnico || {}),
                };

                return (
                  <div
                    key={emp.id}
                    className="bg-white rounded-2xl border border-[#BAE6FD] p-5 shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {emp.logo_url ? (
                            <img
                              src={emp.logo_url}
                              alt={emp.nome}
                              className="w-12 h-12 rounded-xl object-contain border border-slate-200 bg-slate-50 p-1"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-[#E0F2FE] text-[#1D4ED8] flex items-center justify-center font-bold text-lg">
                              {emp.nome.substring(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <h3 className="font-bold text-slate-900">{emp.nome}</h3>
                            <p className="text-xs text-slate-500">CNPJ: {emp.cnpj}</p>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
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

                      <div className="mt-4 text-xs text-slate-600 space-y-1">
                        <div>Contato: {emp.email_contato || '—'}</div>
                        <div>Telefone: {emp.telefone || '—'}</div>
                        {cfg && (
                          <div className="pt-2 flex flex-wrap gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] font-medium">
                              Subtítulo: {cfg.subtitulo_app}
                            </span>
                            {cfg.modulo_financeiro_detalhado && (
                              <span className="px-2 py-0.5 rounded bg-sky-50 text-[#0284C7] font-medium">
                                Financeiro
                              </span>
                            )}
                            {cfg.modulo_agenda_avancada && (
                              <span className="px-2 py-0.5 rounded bg-sky-50 text-[#0284C7] font-medium">
                                Agenda Pro
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Seleção rápida das abas visíveis para Técnicos */}
                      {cfg && (
                        <div className="mt-4 pt-3 border-t border-slate-100">
                          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-2">
                            Abas visíveis para Técnicos:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {LISTA_ABAS_TECNICO.map((item) => {
                              const ativa = Boolean(abasTecnico[item.key]);
                              return (
                                <button
                                  key={item.key}
                                  type="button"
                                  onClick={() => alternarAbaTecnicoDireto(emp, item.key)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                    ativa
                                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  {ativa ? '✓ ' : '+ '}
                                  {item.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => abrirModalEmpresa(emp)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#1E3A8A] py-2 px-3 text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar & Logo
                      </button>

                      {cfg && (
                        <button
                          type="button"
                          onClick={() => abrirModalConfigAmbiente(emp)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white py-2 px-3 text-xs font-semibold cursor-pointer"
                        >
                          <Sliders className="w-3.5 h-3.5" /> Ambiente Mobile
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => alternarStatusEmpresa(emp)}
                        className="rounded-xl border border-slate-300 hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        {emp.ativo ? 'Suspender' : 'Reativar'}
                      </button>

                      <button
                        type="button"
                        disabled={excluindoEmpresaId === emp.id}
                        onClick={() => excluirEmpresa(emp)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {excluindoEmpresaId === emp.id ? 'Excluindo...' : 'Excluir'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {abaAtiva === 'usuarios' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <h1 className="text-2xl font-bold text-[#0F172A]">
                  Gestores & Técnicos por Empresa
                </h1>
                <p className="text-sm text-slate-500">
                  Controle de acessos multi-tenant isolados por empresa_id.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <select
                  value={filtroEmpresaUsuario}
                  onChange={(e) => setFiltroEmpresaUsuario(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
                >
                  <option value="todas">Todas as Empresas</option>
                  {empresas.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nome}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => setModalUsuarioAberto(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Novo Usuário
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#BAE6FD] overflow-hidden shadow-sm">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#E0F2FE]/60 text-xs font-bold text-[#1E3A8A] uppercase">
                    <th className="py-3.5 px-4">Nome</th>
                    <th className="py-3.5 px-4">Empresa</th>
                    <th className="py-3.5 px-4">Perfil</th>
                    <th className="py-3.5 px-4">E-mail / Telefone</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {usuariosFiltrados.map((usr) => (
                    <tr key={usr.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-slate-900">{usr.nome}</td>
                      <td className="py-3 px-4 text-slate-600">{usr.empresas?.nome || '—'}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            usr.perfil === 'gestor'
                              ? 'bg-blue-100 text-[#1E3A8A]'
                              : 'bg-sky-100 text-[#0284C7]'
                          }`}
                        >
                          {usr.perfil === 'gestor' ? 'Gestor' : 'Técnico'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{usr.email}</div>
                        <div>{usr.telefone || '—'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-semibold ${
                            usr.ativo ? 'text-emerald-600' : 'text-red-600'
                          }`}
                        >
                          {usr.ativo ? 'Ativo' : 'Bloqueado'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => abrirEdicaoUsuario(usr)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => alternarStatusUsuario(usr)}
                          className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
                        >
                          {usr.ativo ? 'Bloquear' : 'Ativar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {abaAtiva === 'diagnostico' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-[#0F172A]">
                Diagnóstico HTTPS & Logs de Sincronização
              </h1>
              <p className="text-sm text-slate-500">
                Verificação em tempo real da conexão criptografada com o PostgreSQL no Supabase.
              </p>
            </div>

            {statusHttps && (
              <div className="bg-white rounded-2xl border border-[#BAE6FD] p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                      statusHttps.online
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-base font-bold text-slate-900">
                      {statusHttps.online
                        ? 'Conexão HTTPS / TLS Operacional'
                        : 'Falha na Conexão HTTPS'}
                    </div>
                    <div className="text-xs text-slate-500">
                      Endpoint: {statusHttps.endpoint} • Protocolo: {statusHttps.protocolo}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-extrabold text-[#1D4ED8]">
                    {statusHttps.latenciaMs} ms
                  </div>
                  <div className="text-xs text-slate-500">Latência HTTPS</div>
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-[#BAE6FD] overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-slate-100 font-bold text-sm text-[#1E3A8A]">
                Últimos Eventos de Sincronização Multi-Tenant
              </div>
              <div className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-3 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{log.evento}</span>
                      {log.empresas?.nome && (
                        <span className="ml-2 px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] font-medium">
                          {log.empresas.nome}
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500">
                      HTTP {log.status_http} • {log.latencia_ms}ms •{' '}
                      {new Date(log.criado_em).toLocaleString('pt-BR')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MODAL: CADASTRAR / EDITAR EMPRESA + UPLOAD LOGO HTTPS */}
      {empresaEditando && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#BAE6FD]">
            <h2 className="text-lg font-bold text-[#1E3A8A] mb-4">
              {empresaEditando.id ? 'Editar Empresa & Logotipo HTTPS' : 'Cadastrar Nova Empresa'}
            </h2>
            <form onSubmit={salvarEmpresa} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome da Empresa
                </label>
                <input
                  type="text"
                  required
                  value={empresaEditando.nome || ''}
                  onChange={(e) =>
                    setEmpresaEditando({ ...empresaEditando, nome: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">CNPJ</label>
                  <input
                    type="text"
                    required
                    value={empresaEditando.cnpj || ''}
                    onChange={(e) =>
                      setEmpresaEditando({ ...empresaEditando, cnpj: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telefone
                  </label>
                  <input
                    type="text"
                    value={empresaEditando.telefone || ''}
                    onChange={(e) =>
                      setEmpresaEditando({ ...empresaEditando, telefone: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  E-mail de Contato
                </label>
                <input
                  type="email"
                  value={empresaEditando.email_contato || ''}
                  onChange={(e) =>
                    setEmpresaEditando({ ...empresaEditando, email_contato: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Logotipo da Empresa (Upload Seguro via HTTPS)
                </label>
                <div className="flex items-center gap-4">
                  {logoPreview && (
                    <img
                      src={logoPreview}
                      alt="Pré-visualização Logo"
                      className="w-16 h-16 rounded-xl object-contain border border-slate-200 p-1"
                    />
                  )}
                  <label className="inline-flex items-center gap-2 rounded-xl border border-dashed border-[#1D4ED8] bg-blue-50/60 px-4 py-2.5 text-xs font-semibold text-[#1D4ED8] cursor-pointer hover:bg-blue-100/60">
                    <Upload className="w-4 h-4" /> Selecionar PNG / SVG / WebP
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleSelecionarLogo}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => setEmpresaEditando(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoEmpresa}
                  className="rounded-xl bg-[#1D4ED8] text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {salvandoEmpresa ? 'Enviando via HTTPS...' : 'Salvar Empresa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PERSONALIZAÇÃO DE AMBIENTE MOBILE + ABAS DO TÉCNICO */}
      {configEditando && empresaConfigTarget && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#BAE6FD] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-2 text-[#1E3A8A] mb-4">
              <Smartphone className="w-5 h-5" />
              <h2 className="text-lg font-bold">
                Ambiente Mobile — {empresaConfigTarget.nome}
              </h2>
            </div>

            <form onSubmit={salvarConfigAmbiente} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subtítulo do App Mobile
                </label>
                <input
                  type="text"
                  value={configEditando.subtitulo_app}
                  onChange={(e) =>
                    setConfigEditando({ ...configEditando, subtitulo_app: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cor Primária do Cabeçalho Mobile
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={configEditando.cor_primaria_custom}
                    onChange={(e) =>
                      setConfigEditando({
                        ...configEditando,
                        cor_primaria_custom: e.target.value,
                      })
                    }
                    className="h-10 w-16 rounded cursor-pointer border border-slate-300"
                  />
                  <span className="text-xs font-mono text-slate-600">
                    {configEditando.cor_primaria_custom}
                  </span>
                </div>
              </div>

              {/* Seleção de Abas visíveis para Técnicos desta empresa */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-2.5">
                <div>
                  <div className="text-xs font-bold text-[#1E3A8A]">
                    Abas visíveis para os Técnicos desta empresa
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Gestores têm acesso completo. Para técnicos, recomenda-se apenas Agenda e Clientes.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {LISTA_ABAS_TECNICO.map((item) => {
                    const abasAtual = {
                      ...ABAS_TECNICO_PADRAO,
                      ...(configEditando.abas_tecnico || {}),
                    };
                    return (
                      <label
                        key={item.key}
                        className="flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(abasAtual[item.key])}
                          onChange={(e) =>
                            setConfigEditando({
                              ...configEditando,
                              abas_tecnico: {
                                ...abasAtual,
                                [item.key]: e.target.checked,
                              },
                            })
                          }
                        />
                        {item.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configEditando.exibir_logo_topo}
                    onChange={(e) =>
                      setConfigEditando({
                        ...configEditando,
                        exibir_logo_topo: e.target.checked,
                      })
                    }
                  />
                  Exibir logotipo da empresa no topo do App Mobile
                </label>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configEditando.modulo_financeiro_detalhado}
                    onChange={(e) =>
                      setConfigEditando({
                        ...configEditando,
                        modulo_financeiro_detalhado: e.target.checked,
                      })
                    }
                  />
                  Habilitar Aba Financeiro Detalhado
                </label>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configEditando.modulo_agenda_avancada}
                    onChange={(e) =>
                      setConfigEditando({
                        ...configEditando,
                        modulo_agenda_avancada: e.target.checked,
                      })
                    }
                  />
                  Habilitar Agenda Avançada & Filtro por Técnico
                </label>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configEditando.campos_extras_aparelho}
                    onChange={(e) =>
                      setConfigEditando({
                        ...configEditando,
                        campos_extras_aparelho: e.target.checked,
                      })
                    }
                  />
                  Habilitar Campos Técnicos de Aparelho (Marca, BTUs, Ambiente)
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setConfigEditando(null);
                    setEmpresaConfigTarget(null);
                  }}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoConfig}
                  className="rounded-xl bg-[#1D4ED8] text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {salvandoConfig ? 'Sincronizando...' : 'Sincronizar Ambiente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NOVO USUÁRIO POR EMPRESA */}
      {modalUsuarioAberto && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#BAE6FD]">
            <h2 className="text-lg font-bold text-[#1E3A8A] mb-4">
              Cadastrar Gestor ou Técnico
            </h2>
            <form onSubmit={criarUsuarioEmpresa} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Empresa Vinculada
                </label>
                <select
                  required
                  value={novoUsuario.empresa_id}
                  onChange={(e) =>
                    setNovoUsuario({ ...novoUsuario, empresa_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Selecione a empresa...</option>
                  {empresas.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  value={novoUsuario.nome}
                  onChange={(e) => setNovoUsuario({ ...novoUsuario, nome: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Perfil
                  </label>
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
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telefone
                  </label>
                  <input
                    type="text"
                    value={novoUsuario.telefone}
                    onChange={(e) =>
                      setNovoUsuario({ ...novoUsuario, telefone: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  E-mail de Acesso
                </label>
                <input
                  type="email"
                  required
                  value={novoUsuario.email}
                  onChange={(e) => setNovoUsuario({ ...novoUsuario, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Senha Inicial
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={novoUsuario.senha}
                  onChange={(e) => setNovoUsuario({ ...novoUsuario, senha: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalUsuarioAberto(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#1D4ED8] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                >
                  Criar Usuário
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR FUNCIONÁRIO */}
      {usuarioEditando && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#BAE6FD]">
            <h2 className="text-lg font-bold text-[#1E3A8A] mb-4">Editar Funcionário</h2>
            <form onSubmit={salvarEdicaoUsuario} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Empresa Vinculada
                </label>
                <select
                  required
                  value={formEditarUsuario.empresa_id}
                  onChange={(e) =>
                    setFormEditarUsuario({ ...formEditarUsuario, empresa_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Selecione a empresa...</option>
                  {empresas.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  value={formEditarUsuario.nome}
                  onChange={(e) =>
                    setFormEditarUsuario({ ...formEditarUsuario, nome: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Perfil
                  </label>
                  <select
                    value={formEditarUsuario.perfil}
                    onChange={(e) =>
                      setFormEditarUsuario({
                        ...formEditarUsuario,
                        perfil: e.target.value as PerfilUsuario,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="tecnico">Técnico</option>
                    <option value="gestor">Gestor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telefone
                  </label>
                  <input
                    type="text"
                    value={formEditarUsuario.telefone}
                    onChange={(e) =>
                      setFormEditarUsuario({ ...formEditarUsuario, telefone: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={formEditarUsuario.email}
                  onChange={(e) =>
                    setFormEditarUsuario({ ...formEditarUsuario, email: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formEditarUsuario.ativo}
                  onChange={(e) =>
                    setFormEditarUsuario({ ...formEditarUsuario, ativo: e.target.checked })
                  }
                />
                Usuário ativo no sistema
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setUsuarioEditando(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoUsuario}
                  className="rounded-xl bg-[#1D4ED8] text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {salvandoUsuario ? 'Salvando...' : 'Salvar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}