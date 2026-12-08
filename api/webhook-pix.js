import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, service: 'twins-sweetie-webhook-pix' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  try {
    const body = req.body || {};
    const queryId = req.query?.['data.id'] || req.query?.id;
    const paymentId = body?.data?.id || queryId;

    if (!paymentId) {
      return res.status(200).json({ received: true, ignored: 'sem paymentId' });
    }

    const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

    if (!accessToken || !supabaseUrl || !supabaseKey) {
      return res.status(500).json({ error: 'Variáveis de ambiente incompletas no servidor' });
    }

    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!mpRes.ok) {
      return res.status(200).json({ received: true, mpStatusFetch: mpRes.status });
    }

    const payment = await mpRes.json();

    if (payment.status === 'approved') {
      const supabase = createClient(supabaseUrl, supabaseKey);

      if (payment.external_reference) {
        await supabase
          .from('pedidos')
          .update({ status: 'Em Produção' })
          .eq('codigo_pedido', String(payment.external_reference));
      } else {
        await supabase
          .from('pedidos')
          .update({ status: 'Em Produção' })
          .eq('mp_payment_id', String(payment.id));
      }
    }

    return res.status(200).json({ received: true, status: payment.status || 'ok' });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Erro no webhook Pix' });
  }
}
