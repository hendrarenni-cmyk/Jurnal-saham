module.exports = async (req, res) => {
  const codes = String(req.query.codes || '')
    .toUpperCase().split(',')
    .map(s => s.replace(/[^A-Z0-9]/g, '')).filter(Boolean).slice(0, 40);
  const out = {};
  const prevBiz = iso => {
    const x = new Date(iso + 'T00:00:00Z');
    do { x.setUTCDate(x.getUTCDate() - 1); } while (x.getUTCDay() === 0 || x.getUTCDay() === 6);
    return x.toISOString().slice(0, 10);
  };
  await Promise.all(codes.map(async code => {
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${code}.JK?range=3y&interval=1mo&events=div`;
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' } });
      if (!r.ok) return;
      const j = await r.json();
      const d = j.chart && j.chart.result && j.chart.result[0];
      if (!d) return;
      const off = (d.meta && d.meta.gmtoffset) || 0;
      const iso = t => new Date((t + off) * 1000).toISOString().slice(0, 10);
      const divs = (d.events && d.events.dividends) || {};
      out[code] = Object.values(divs)
        .filter(v => v && v.amount > 0)
        .map(v => { const ex = iso(v.date); return { ex, cum: prevBiz(ex), amount: v.amount }; })
        .sort((a, b) => a.ex.localeCompare(b.ex));
    } catch (e) {}
  }));
  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600');
  res.status(200).json(out);
};
