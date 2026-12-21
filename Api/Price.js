export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');

  const raw = String(req.query.symbols || '').trim();
  if (!raw) {
    return res.status(400).json({ error: 'Parameter symbols wajib diisi' });
  }

  const codes = [...new Set(
    raw.split(',').map(s => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')).filter(Boolean)
  )].slice(0, 40);

  const prices = {};
  const prevCloses = {};
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept': 'application/json'
  };

  await Promise.all(codes.map(async (code) => {
    for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
      try {
        const url = `https://${host}/v8/finance/chart/${encodeURIComponent(code)}.JK?interval=1d&range=1d`;
        const r = await fetch(url, { headers });
        if (!r.ok) continue;
        const data = await r.json();
        const meta = data?.chart?.result?.[0]?.meta;
        if (typeof meta?.regularMarketPrice === 'number' && meta.regularMarketPrice > 0) {
          prices[code] = Math.round(meta.regularMarketPrice);
          const prev = meta.chartPreviousClose || meta.previousClose;
          if (typeof prev === 'number' && prev > 0) {
            prevCloses[code] = Math.round(prev);
          }
          break;
        }
      } catch (_) {}
    }
  }));

  return res.status(200).json({ prices, prevCloses });
}
