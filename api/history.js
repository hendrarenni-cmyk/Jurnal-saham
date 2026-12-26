export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');

  const raw = String(req.query.symbols || '').trim();
  if (!raw) {
    return res.status(400).json({ error: 'Parameter symbols wajib diisi' });
  }

  const allowedRanges = new Set(['1mo', '3mo', '6mo', '1y', '2y', '5y']);
  const reqRange = String(req.query.range || '1y').trim();
  const range = allowedRanges.has(reqRange) ? reqRange : '1y';

  const tokens = [...new Set(
    raw.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
  )].slice(0, 40);

  const history = {};
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept': 'application/json'
  };

  await Promise.all(tokens.map(async (tok) => {
    const isIhsg = tok === 'IHSG' || tok === 'JKSE' || tok === '^JKSE';
    const clean = tok.replace(/[^A-Z0-9]/g, '');
    if (!isIhsg && !clean) return;
    const outKey = isIhsg ? 'IHSG' : clean;
    const yahooSym = isIhsg ? '^JKSE' : `${clean}.JK`;

    for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
      try {
        const url = `https://${host}/v8/finance/chart/${encodeURIComponent(yahooSym)}?range=${range}&interval=1d`;
        const r = await fetch(url, { headers });
        if (!r.ok) continue;
        const data = await r.json();
        const result = data?.chart?.result?.[0];
        const tsArr = result?.timestamp;
        const closeArr = result?.indicators?.quote?.[0]?.close;
        if (!Array.isArray(tsArr) || !Array.isArray(closeArr)) continue;

        const map = {};
        for (let i = 0; i < tsArr.length; i++) {
          const ts = tsArr[i];
          const cl = closeArr[i];
          if (typeof ts !== 'number' || typeof cl !== 'number' || !(cl > 0)) continue;
          const dStr = new Date(ts * 1000).toISOString().slice(0, 10);
          map[dStr] = isIhsg ? Math.round(cl * 100) / 100 : Math.round(cl);
        }
        if (Object.keys(map).length > 0) {
          history[outKey] = map;
          break;
        }
      } catch (_) {}
    }
  }));

  return res.status(200).json({ history, range });
}
