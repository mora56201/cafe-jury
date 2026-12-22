// API 키는 Vercel 환경변수에만 둡니다. 브라우저에는 노출되지 않습니다.
const REGIONS = ['busan-seomyeon', 'busan-haeundae', 'busan'];

module.exports = async (req, res) => {
  const region = req.query.region;
  if (!REGIONS.includes(region)) return res.status(400).json({ error: '지원하지 않는 지역입니다.' });
  try {
    const r = await fetch(
      `https://www.genrank.com/api/v2/questions/places-cafes--${region}/results?language=ko`,
      { headers: { Authorization: `Bearer ${process.env.GENRANK_API_KEY}` } }
    );
    if (!r.ok) return res.status(r.status).json({ error: `데이터를 불러오지 못했어요 (${r.status})` });
    const d = await r.json();
    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=86400');
    res.json({ week: d.week_start, question: d.question.text, models: d.models,
      entities: d.entities, cells: d.cells_4w.cells });
  } catch (e) {
    res.status(502).json({ error: '잠시 후 다시 시도해 주세요.' });
  }
};
