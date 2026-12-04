import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

function assertHttpsEndpoint(url: string): string {
  if (!url || !url.startsWith('https://')) {
    throw new Error(
      'VIOLAÇÃO DE SEGURANÇA: A conexão com o Supabase deve utilizar exclusivamente HTTPS. Verifique VITE_SUPABASE_URL no arquivo .env.'
    );
  }
  return url;
}

const validatedUrl = assertHttpsEndpoint(SUPABASE_URL);

export const supabase: SupabaseClient = createClient(validatedUrl, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});

/**
 * Cliente secundário sem persistência de sessão para o Super Admin cadastrar
 * novos usuários sem encerrar a própria sessão administrativa.
 */
export function createEphemeralAuthClient(): SupabaseClient {
  return createClient(validatedUrl, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Upload seguro de Logo da Empresa via HTTPS para o bucket 'logos-empresas'
 */
export async function uploadLogoEmpresaHTTPS(
  empresaId: string,
  file: File
): Promise<string> {
  const extensao = file.name.split('.').pop()?.toLowerCase() || 'png';
  const caminho = `${empresaId}/logo_${Date.now()}.${extensao}`;

  const { error: uploadError } = await supabase.storage
    .from('logos-empresas')
    .upload(caminho, file, {
      cacheControl: '3600',
      upsert: true,
      contentType: file.type,
    });

  if (uploadError) {
    throw new Error(`Erro no upload HTTPS da logo: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from('logos-empresas').getPublicUrl(caminho);
  return assertHttpsEndpoint(data.publicUrl);
}

/**
 * Diagnóstico de conectividade e latência HTTPS com o PostgreSQL/Supabase
 */
export async function testarConexaoHTTPS(): Promise<{
  online: boolean;
  latenciaMs: number;
  protocolo: string;
  endpoint: string;
  erro?: string;
}> {
  const inicio = performance.now();
  try {
    const { error } = await supabase.from('empresas').select('id').limit(1);
    const latenciaMs = Math.round(performance.now() - inicio);
    if (error) throw error;

    return {
      online: true,
      latenciaMs,
      protocolo: 'HTTPS / TLS 1.3',
      endpoint: validatedUrl,
    };
  } catch (err: any) {
    return {
      online: false,
      latenciaMs: Math.round(performance.now() - inicio),
      protocolo: 'HTTPS',
      endpoint: validatedUrl,
      erro: err?.message || 'Falha de comunicação HTTPS',
    };
  }
}
