import { NextResponse } from 'next/server';

const ALERT_COOKIE = 'demo_alert_sent';

function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function proxy(request, event) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const path = request.nextUrl.pathname;
  const alreadyAlerted = request.cookies.get(ALERT_COOKIE)?.value === '1';

  const isPageRequest =
    request.method === 'GET' &&
    !path.startsWith('/_next') &&
    !path.startsWith('/api') &&
    !path.includes('.') &&
    request.headers.get('purpose') !== 'prefetch' &&
    !request.headers.has('next-router-prefetch');

  const response = NextResponse.next();

  // Off unless VISITOR_ALERTS=on: this sends each visitor's IP to Telegram and to a geolocation
  // service, and the cookie it sets makes every page response uncacheable.
  const enabled = process.env.VISITOR_ALERTS === 'on';

  if (enabled && isPageRequest && !alreadyAlerted && token && chatId) {
    const ip = getClientIp(request);
    const alertPromise = sendAlert(ip, path, token, chatId).catch((error) => {
      console.error('Visitor Telegram alert failed:', error);
    });

    if (event?.waitUntil) {
      event.waitUntil(alertPromise);
    }

    response.cookies.set(ALERT_COOKIE, '1', {
      httpOnly: true,
      maxAge: 60 * 60 * 12, // 12 hours
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
  }

  return response;
}

function getClientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const clientIp = forwarded.split(',')[0].trim();
    if (clientIp) return clientIp;
  }
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-real-ip') ||
    request.ip ||
    'unknown'
  );
}

async function sendAlert(ip, path, token, chatId) {
  const geo = await getLocation(ip);
  const locationText = [geo.city, geo.region, geo.country].filter(Boolean).join(', ') || 'Unknown';
  const timeText = new Date().toLocaleString('en-US', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'medium',
  });

  const message =
    '🚨 <b>Someone opened your IELTS Portal</b>\n\n' +
    `🕒 <b>Time:</b> ${escapeHtml(timeText)} (IST)\n` +
    `📍 <b>Location:</b> ${escapeHtml(locationText)}\n` +
    `🌐 <b>IP:</b> <code>${escapeHtml(ip)}</code>\n` +
    `🏢 <b>ISP:</b> ${escapeHtml(geo.isp || 'Unknown')}\n` +
    `📄 <b>Path:</b> <code>${escapeHtml(path)}</code>`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Telegram notification failed: ${response.status} ${errText}`);
    }
  } finally {
    clearTimeout(timeoutId);
  }
}

async function getLocation(ip) {
  if (!ip || ip === 'unknown' || isPrivateIp(ip)) return {};

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);

  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return {};

    const data = await response.json();
    if (data.success === false) return {};

    return {
      city: data.city,
      region: data.region,
      country: data.country,
      isp: data.connection?.isp,
    };
  } catch (error) {
    console.error('Geo lookup failed:', error);
    return {};
  } finally {
    clearTimeout(timeoutId);
  }
}

function isPrivateIp(ip) {
  const octets = ip.split('.');
  const secondOctet = Number(octets[1]);

  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    (octets[0] === '172' && secondOctet >= 16 && secondOctet <= 31) ||
    ip.startsWith('fc') ||
    ip.startsWith('fd') ||
    ip.startsWith('fe80:')
  );
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

