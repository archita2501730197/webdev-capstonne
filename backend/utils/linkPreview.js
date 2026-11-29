const dns = require('dns').promises;
const net = require('net');

const isPrivateIp = (ip) => {
  if (!net.isIP(ip)) return true;
  if (ip === '::1' || ip === '127.0.0.1' || ip.startsWith('127.')) return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return true;
  if (ip.toLowerCase().startsWith('fc') || ip.toLowerCase().startsWith('fd') || ip.toLowerCase().startsWith('fe80')) {
    return true;
  }
  return false;
};

const extractMeta = (html, url) => {
  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const descMatch =
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  const imgMatch = html.match(
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i
  );

  return {
    url,
    title: titleMatch ? titleMatch[1].trim().slice(0, 140) : new URL(url).hostname,
    description: descMatch ? descMatch[1].trim().slice(0, 220) : '',
    image: imgMatch ? imgMatch[1].trim() : '',
  };
};

const fetchSafeLinkPreview = async (rawUrl) => {
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (parsed.hostname === 'localhost') return null;

    const resolved = await dns.lookup(parsed.hostname);
    if (isPrivateIp(resolved.address)) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);

    const res = await fetch(parsed.toString(), {
      signal: controller.signal,
      redirect: 'manual',
      headers: { 'User-Agent': 'ChatBuddy-LinkPreview/1.0' },
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('text/html')) return null;

    const html = (await res.text()).slice(0, 120000);
    return extractMeta(html, parsed.toString());
  } catch {
    return null;
  }
};

module.exports = { fetchSafeLinkPreview };
