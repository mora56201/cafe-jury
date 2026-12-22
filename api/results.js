// API 키는 Vercel 환경변수(GENRANK_API_KEY)에만 둡니다. 브라우저에는 노출되지 않습니다.
const REGIONS = ['busan-seomyeon', 'busan-haeundae', 'busan'];
const REQUEST_TIMEOUT_MS = 8000;
const DEFAULT_SOURCE_URL = 'https://www.genrank.com/ko-kr';

module.exports = async (req, res) => {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'GET 요청만 지원합니다.' });
  }

  const region = typeof req.query?.region === 'string' ? req.query.region : '';
  if (!REGIONS.includes(region)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ error: '지원하지 않는 지역입니다.' });
  }

  const apiKey = process.env.GENRANK_API_KEY;
  if (!apiKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ error: '서버에 GENRANK_API_KEY 환경 변수가 설정되지 않았습니다.' });
  }

  const questionSlug = `places-cafes--${region}`;
  const apiUrl = `https://www.genrank.com/api/v2/questions/${questionSlug}/results?language=ko`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);

  try {
    const r = await fetch(apiUrl, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json'
      },
      signal: ctrl.signal
    });

    if (!r.ok) {
      res.setHeader('Cache-Control', 'no-store');
      if (r.status === 401 || r.status === 403) {
        return res.status(r.status).json({ error: 'API 키 인증에 실패했습니다. Vercel 환경 변수를 확인해 주세요.' });
      }
      if (r.status === 429) {
        return res.status(429).json({ error: '요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.' });
      }
      return res.status(r.status).json({ error: `데이터를 불러오지 못했어요 (${r.status})` });
    }

    const d = await r.json();
    const models = Array.isArray(d?.models) ? d.models : [];
    const entities = Array.isArray(d?.entities) ? d.entities : [];
    const cells = Array.isArray(d?.cells_4w?.cells) ? d.cells_4w.cells : [];

    // GenRank 응답에 원문 페이지 URL이 있으면 그대로 전달하고, 없으면 기본 한국 순위 페이지로 연결
    const sourceUrl =
      d?.question?.url ||
      d?.question?.page_url ||
      d?.source_url ||
      d?.url ||
      DEFAULT_SOURCE_URL;

    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=86400');
    return res.status(200).json({
      week: d?.week_start || '',
      question: d?.question?.text || '',
      question_id: d?.question?.id || questionSlug,
      source_url: sourceUrl,
      models,
      entities,
      cells
    });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    if (e?.name === 'AbortError') {
      return res.status(504).json({ error: 'GenRank 서버 응답이 지연되었습니다. 잠시 후 다시 시도해 주세요.' });
    }
    return res.status(502).json({ error: '일시적인 네트워크 오류입니다. 잠시 후 다시 시도해 주세요.' });
  } finally {
    clearTimeout(timer);
  }
};