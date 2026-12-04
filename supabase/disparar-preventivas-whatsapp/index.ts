import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const WHATSAPP_API_URL = Deno.env.get('WHATSAPP_API_URL') || ''; // Ex.: https://graph.facebook.com/v21.0/SEU_PHONE_ID/messages
const WHATSAPP_TOKEN = Deno.env.get('WHATSAPP_TOKEN') || '';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function normalizarTelefoneBR(telefone: string): string {
  const digitos = (telefone || '').replace(/\D/g, '');
  if (!digitos) return '';
  return digitos.startsWith('55') && digitos.length >= 12 ? digitos : `55${digitos}`;
}

function somarDiasISO(dataISO: string, dias: number): string {
  const dt = new Date(`${dataISO}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + dias);
  return dt.toISOString().split('T')[0];
}

function formatarDataBR(dataISO: string): string {
  if (!dataISO) return '';
  const partes = dataISO.split('-');
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : dataISO;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const hojeISO = new Date().toISOString().split('T')[0];
    const limiteJanelaISO = somarDiasISO(hojeISO, 7);

    let manutencaoIdFiltro: string | null = null;
    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      manutencaoIdFiltro = body?.manutencao_id || null;
    }

    let query = supabase
      .from('manutencoes_preventivas')
      .select(`
        id,
        empresa_id,
        contrato_id,
        cliente_id,
        data_prevista,
        intervalo_meses,
        status,
        empresas ( nome ),
        clientes ( nome, telefone_whatsapp ),
        contratos ( periodicidade, status, dias_antecedencia_alerta )
      `)
      .eq('status', 'pendente');

    if (manutencaoIdFiltro) {
      query = query.eq('id', manutencaoIdFiltro);
    } else {
      query = query.lte('data_prevista', limiteJanelaISO);
    }

    const { data: preventivas, error } = await query;
    if (error) throw error;

    const resultados: Array<{ manutencao_id: string; status: string; detalhe?: string }> = [];

    for (const item of preventivas || []) {
      const contrato = (item as any).contratos;
      const cliente = (item as any).clientes;
      const empresa = (item as any).empresas;

      // Se houver contrato vinculado em rotina automática, só dispara se estiver ativo
      if (!manutencaoIdFiltro && contrato && contrato.status !== 'ativo') {
        continue;
      }

      const antecedencia = Number(contrato?.dias_antecedencia_alerta ?? 3);
      const dataDisparoIdeal = somarDiasISO(item.data_prevista, -antecedencia);

      if (!manutencaoIdFiltro && hojeISO < dataDisparoIdeal) {
        continue;
      }

      const telefone = normalizarTelefoneBR(cliente?.telefone_whatsapp || '');
      if (!telefone) {
        resultados.push({
          manutencao_id: item.id,
          status: 'ignorado',
          detalhe: 'Cliente sem telefone WhatsApp válido',
        });
        continue;
      }

      const { data: logExistente } = await supabase
        .from('logs_whatsapp_preventiva')
        .select('id, status_envio')
        .eq('manutencao_id', item.id)
        .eq('ciclo_referencia', item.data_prevista)
        .maybeSingle();

      if (logExistente?.status_envio === 'enviado') {
        resultados.push({
          manutencao_id: item.id,
          status: 'ja_enviado',
          detalhe: 'Ciclo já notificado anteriormente',
        });
        continue;
      }

      const dataFormatada = formatarDataBR(item.data_prevista);
      const mensagem =
        `Olá ${cliente.nome}! Aqui é da *${empresa?.nome || 'ClimaControl'}*. ` +
        `Está chegando a data da sua *próxima limpeza / manutenção preventiva*, prevista para *${dataFormatada}*. ` +
        `Vamos marcar para fazer a limpeza? Qual melhor dia e horário para você?`;

      const { data: logRow, error: erroLog } = await supabase
        .from('logs_whatsapp_preventiva')
        .upsert(
          {
            empresa_id: item.empresa_id,
            manutencao_id: item.id,
            cliente_id: item.cliente_id,
            telefone_destino: telefone,
            ciclo_referencia: item.data_prevista,
            mensagem,
            status_envio: 'pendente',
            erro_detalhe: null,
          },
          { onConflict: 'manutencao_id,ciclo_referencia' }
        )
        .select('id')
        .single();

      if (erroLog || !logRow) {
        resultados.push({
          manutencao_id: item.id,
          status: 'falhou',
          detalhe: erroLog?.message || 'Falha ao gravar log inicial',
        });
        continue;
      }

      try {
        let providerId = `simulado_${Date.now()}`;

        if (WHATSAPP_API_URL && WHATSAPP_TOKEN) {
          const resp = await fetch(WHATSAPP_API_URL, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${WHATSAPP_TOKEN}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: telefone,
              type: 'text',
              text: { body: mensagem },
            }),
          });

          const json = await resp.json();
          if (!resp.ok) {
            throw new Error(json?.error?.message || `HTTP ${resp.status}`);
          }
          providerId = json?.messages?.[0]?.id || providerId;
        }

        await supabase
          .from('logs_whatsapp_preventiva')
          .update({
            status_envio: 'enviado',
            provider_message_id: providerId,
            enviado_em: new Date().toISOString(),
            erro_detalhe: null,
          })
          .eq('id', logRow.id);

        resultados.push({ manutencao_id: item.id, status: 'enviado', detalhe: providerId });
      } catch (err: any) {
        await supabase
          .from('logs_whatsapp_preventiva')
          .update({
            status_envio: 'falhou',
            erro_detalhe: err?.message || 'Erro desconhecido no gateway WhatsApp',
          })
          .eq('id', logRow.id);

        resultados.push({
          manutencao_id: item.id,
          status: 'falhou',
          detalhe: err?.message,
        });
      }
    }

    return new Response(
      JSON.stringify({ ok: true, processados: resultados.length, resultados }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Erro interno' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});