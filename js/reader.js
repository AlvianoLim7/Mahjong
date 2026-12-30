// Sends a photo to an AI service and gets back a list of tiles.
// The key stays in this browser. It is only sent to Google or Anthropic, whichever it belongs to.
import { ALL_TILES } from './scoring.js?v=myajdxl7';
import { disk } from './store.js?v=myajdxl7';

export const CLAUDE_MODEL = 'claude-sonnet-5-6';
export const getKey = () => disk.get('aiKey', '');
export const setKey = k => { k ? disk.set('aiKey', k.trim()) : disk.del('aiKey'); disk.del('gemini'); };
const isClaude = k => k.startsWith('sk-ant-');

const PROMPT = `This photo shows a winning mahjong hand (Chinese / Hong Kong tiles). List every face-up tile that belongs to the hand.

Codes:
1m-9m = Characters (Chinese number above a red 萬)
1s-9s = Bamboo (sticks; 1s is usually a bird)
1p-9p = Dots (circles)
E S W N = winds 東 南 西 北
R = red dragon 中, G = green dragon 發, B = white dragon (blank tile or an empty frame)
F1-F4 = flowers 梅 蘭 菊 竹, Q1-Q4 = seasons 春 夏 秋 冬

Rules:
- Go row by row, left to right. Tiles may be upside down or sideways.
- Count the dots and sticks one by one. Do not guess a number from what would make a good hand.
- Some tiles have a small printed number or letter in a corner. Use it if you can read it.
- If four tiles are grouped as a kong with some face down, list that tile four times.
- Ignore face-down walls, discards, dice and chips.
- A hand normally has 14 to 18 tiles, plus flowers. Report what you see even if the count is different.

Answer with JSON only, no other text:
{"tiles":["1m","2m"],"unsure":[1]}
"unsure" holds the positions (starting at 0) of tiles you could not read clearly.`;

/** Makes the photo smaller, so it uploads quickly and costs less. */
export async function shrink(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error('This photo type cannot be opened here. Try a JPG or PNG, or take a new photo.'); });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .88);
  } finally { URL.revokeObjectURL(url); }
}

export function parseTiles(text) {
  const m = text.match(/\{[\s\S]*\}/);
  let d; try { d = JSON.parse(m[0]); } catch { throw new Error('The photo reader sent back something unreadable. Try again.'); }
  const tiles = [], unsure = [];
  (d.tiles || []).slice(0, 30).forEach((raw, i) => {
    const t = String(raw).trim(), fixed = [t, t.toLowerCase(), t.toUpperCase()].find(x => ALL_TILES.includes(x));
    if (!fixed) return;
    if ((d.unsure || []).includes(i)) unsure.push(tiles.length);
    tiles.push(fixed);
  });
  if (!tiles.length) throw new Error('No tiles found in this photo. Lay the hand flat, fill the frame and avoid glare.');
  return { tiles, unsure };
}

async function call(url, options) {
  let r;
  try { r = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) }); }
  catch (e) { throw new Error(e.name === 'TimeoutError' ? 'The photo reader took too long. Try again.' : 'Could not reach the photo reader. Check your internet.'); }
  const body = await r.json().catch(() => ({}));
  if (r.ok) return body;
  const detail = body.error?.message || '';
  const badKey = r.status === 401 || r.status === 403 || /api key/i.test(detail);
  const e = new Error(badKey ? 'Your photo key was not accepted. Check it under Photo key.'
    : r.status === 429 ? 'Your photo key has reached its limit for now. Wait a little, or tap the tiles in.'
    : `The photo reader had a problem (${r.status}). ${detail.slice(0, 140)}`);
  e.retry = !badKey && [404, 429, 500, 503].includes(r.status);
  throw e;
}

async function readWithClaude(key, data) {
  const r = await call('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: 8000, messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: PROMPT }] }] }),
  });
  return r.content.filter(b => b.type === 'text').map(b => b.text).join('');
}

const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/';
/** Google renames its models often, so ask which "flash" ones this key can use, newest first. */
export function pickGemini(models) {
  return models.filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => [m.name, m.name.match(/^models\/gemini-(\d+(?:\.\d+)?)-flash$/)]).filter(x => x[1])
    .sort((a, b) => b[1][1] - a[1][1]).map(x => x[0]);
}
async function readWithGemini(key, data) {
  const headers = { 'content-type': 'application/json', 'x-goog-api-key': key };
  let list = disk.get('gemini');
  if (!list?.length) {
    list = pickGemini((await call(GOOGLE + 'models?pageSize=1000', { headers })).models || []).slice(0, 3);
    if (!list.length) throw new Error('This Google key has no model that can read photos.');
    disk.set('gemini', list);
  }
  let last;
  for (const name of list) {
    try {
      const r = await call(`${GOOGLE}${name}:generateContent`, { method: 'POST', headers, body: JSON.stringify({
        contents: [{ parts: [{ inlineData: { mimeType: 'image/jpeg', data } }, { text: PROMPT }] }],
        generationConfig: { responseMimeType: 'application/json' } }) });
      return (r.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    } catch (e) { last = e; if (!e.retry) throw e; }
  }
  disk.del('gemini');
  throw last;
}

export async function readTiles(dataUrl) {
  const key = getKey(), data = dataUrl.split(',')[1];
  return parseTiles(await (isClaude(key) ? readWithClaude : readWithGemini)(key, data));
}
