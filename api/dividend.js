export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=7200');

  const raw = String(req.query.symbols || '').trim();
  if (!raw) {
    return res.status(400).json({ error: 'Parameter symbols wajib diisi' });
  }

  const codes = [...new Set(
    raw.split(',').map(s => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')).filter(Boolean)
  )].slice(0, 40);

  const fmtIso = (dt) => dt.toISOString().slice(0, 10);
  const prevWeekday = (dt) => {
    const d = new Date(dt.getTime());
    d.setUTCDate(d.getUTCDate() - 1);
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
    return d;
  };
  const addDays = (dt, days) => {
    const d = new Date(dt.getTime());
    d.setUTCDate(d.getUTCDate() + days);
    return d;
  };

  const dividends = {};
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept': 'application/json'
  };

  await Promise.all(codes.map(async (code) => {
    for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
      try {
        const url = `https://${host}/v8/finance/chart/${encodeURIComponent(code)}.JK?range=2y&interval=1mo&events=div`;
        const r = await fetch(url, { headers });
        if (!r.ok) continue;
        const data = await r.json();
        const rawDivs = data?.chart?.result?.[0]?.events?.dividends;
        if (rawDivs && typeof rawDivs === 'object') {
          const list = Object.values(rawDivs)
            .map(d => {
              // Yahoo events.dividends date adalah ex-date
              const exDt = new Date(d.date * 1000);
              const cumDt = prevWeekday(exDt);
              const estPayDt = addDays(exDt, 21);
              return {
                y: estPayDt.getUTCFullYear(),
                m: estPayDt.getUTCMonth() + 1,
                dps: Number(d.amount),
                exDate: fmtIso(exDt),
                cumDate: fmtIso(cumDt),
                payDate: fmtIso(estPayDt)
              };
            })
            .filter(x => x.y >= 2024 && x.m >= 1 && x.m <= 12 && x.dps > 0)
            .sort((a, b) => (a.payDate || '').localeCompare(b.payDate || ''));
          if (list.length > 0) {
            dividends[code] = list;
            break;
          }
        }
      } catch (_) {}
    }
  }));

  return res.status(200).json({ dividends });
}
