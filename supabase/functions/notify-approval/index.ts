import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { customer_email, customer_name, store_name, store_city } = await req.json()

    if (!customer_email || !store_name) {
      return new Response(
        JSON.stringify({ error: 'customer_email and store_name are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
    const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@jewelshift.app'

    if (!RESEND_API_KEY) {
      // Log but don't fail — email is best-effort
      console.warn('RESEND_API_KEY not set; skipping email')
      return new Response(
        JSON.stringify({ sent: false, reason: 'RESEND_API_KEY not configured' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const displayName = customer_name || customer_email.split('@')[0]
    const storeLocation = store_city ? ` (${store_city})` : ''

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
</head>
<body style="margin:0;padding:0;background:#f8f4ef;font-family:system-ui,-apple-system,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8f4ef;padding:40px 0;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#1a2744,#263354);padding:32px;text-align:center;">
            <div style="display:inline-flex;align-items:center;gap:10px;">
              <div style="width:40px;height:40px;background:linear-gradient(135deg,#d4a843,#c89a2e);border-radius:10px;display:flex;align-items:center;justify-content:center;">
                <span style="color:#1a2744;font-weight:800;font-size:16px;">JS</span>
              </div>
              <span style="color:#fff;font-size:20px;font-weight:700;letter-spacing:1px;">JEWELSHIFT</span>
            </div>
          </td>
        </tr>

        <!-- Green checkmark banner -->
        <tr>
          <td style="background:#16a34a;padding:20px;text-align:center;">
            <div style="width:48px;height:48px;background:rgba(255,255,255,0.2);border-radius:50%;display:inline-flex;align-items:center;justify-content:center;margin-bottom:8px;">
              <span style="font-size:24px;">✓</span>
            </div>
            <p style="margin:0;color:#fff;font-size:18px;font-weight:700;">You have been approved!</p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:32px;">
            <p style="margin:0 0 16px;color:#374151;font-size:15px;">Hi <strong>${displayName}</strong>,</p>
            <p style="margin:0 0 16px;color:#374151;font-size:15px;">
              Great news! Your request to join
              <strong style="color:#1a2744;">${store_name}${storeLocation}</strong>
              has been <strong style="color:#16a34a;">approved</strong>.
            </p>
            <p style="margin:0 0 24px;color:#374151;font-size:15px;">
              You can now open the JewelShift customer app, select
              <strong>${store_name}</strong>, sign in with your account, and start browsing their jewellery collection.
            </p>

            <!-- Info box -->
            <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:16px;margin-bottom:24px;">
              <p style="margin:0 0 8px;color:#15803d;font-weight:600;font-size:13px;text-transform:uppercase;letter-spacing:0.5px;">What you can do now</p>
              <ul style="margin:0;padding-left:18px;color:#166534;font-size:14px;line-height:1.7;">
                <li>Browse the full jewellery catalog</li>
                <li>Add items to your cart and wishlist</li>
                <li>Place orders directly</li>
                <li>Enrol in Gold Savings plans</li>
              </ul>
            </div>

            <p style="margin:0;color:#9ca3af;font-size:12px;">
              If you did not request access to this store, you can safely ignore this email.
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:20px;text-align:center;">
            <p style="margin:0;color:#9ca3af;font-size:12px;">
              JewelShift · Jewellery B2B &amp; B2C Platform<br/>
              This is an automated notification. Please do not reply.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [customer_email],
        subject: `✅ You're approved to shop at ${store_name}`,
        html,
      }),
    })

    const result = await res.json()

    if (!res.ok) {
      console.error('Resend error:', result)
      return new Response(
        JSON.stringify({ sent: false, error: result }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({ sent: true, id: result.id }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('notify-approval error:', err)
    return new Response(
      JSON.stringify({ sent: false, error: String(err) }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
