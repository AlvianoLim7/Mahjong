// Changes only the parts of the page that are different, instead of rebuilding all of it. This keeps animations smooth.
const keyOf = n => (n.nodeType === 1 ? n.getAttribute('data-key') : null);
function sync(a, b) {
  if (a.isEqualNode(b)) return;
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value && !(name === 'open' && a.nodeName === 'DETAILS')) a.setAttribute(name, value);
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(name === 'open' && a.nodeName === 'DETAILS')) a.removeAttribute(name);
  if (a.nodeName === 'svg' || a.namespaceURI !== 'http://www.w3.org/1999/xhtml') { a.replaceChildren(...b.childNodes); return; }
  children(a, b);
}
function children(a, b) {
  const keyed = new Map(); for (const n of a.childNodes) { const k = keyOf(n); if (k) keyed.set(k, n); }
  let at = a.firstChild;
  for (const want of [...b.childNodes]) {
    const k = keyOf(want); let have = null;
    if (k) have = keyed.get(k) || null;
    else { while (at && keyOf(at)) at = at.nextSibling; if (at && at.nodeName === want.nodeName) have = at; }
    if (have) { if (have === at) at = at.nextSibling; else a.insertBefore(have, at); keyed.delete(k); have.__kept = b; sync(have, want); }
    else { a.insertBefore(want, at); want.__kept = b; }
  }
  for (const n of [...a.childNodes]) { if (n.__kept !== b) n.remove(); else n.__kept = null; }
}
export function morph(root, html) { const t = document.createElement('template'); t.innerHTML = html; children(root, t.content); }
