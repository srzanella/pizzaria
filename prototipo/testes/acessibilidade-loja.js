// Conferência rápida de acessibilidade, para rodar NA PÁGINA (testes/tela-loja.js com um passo { "js": <este arquivo> }
// ou colado no console): botões e links sem nome acessível, contraste de texto abaixo de 4,5:1 (3:1 para texto grande)
// e zoom bloqueado no meta viewport. Devolve um resumo em JSON. Não substitui o axe; cobre o que o comparativo apontou.
(() => {
  const visivel = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const nomeDe = (e) => {
    if (e.getAttribute('aria-label')) return e.getAttribute('aria-label').trim();
    const lb = e.getAttribute('aria-labelledby');
    if (lb) return lb.split(/\s+/).map((id) => (document.getElementById(id) || {}).textContent || '').join(' ').trim();
    const t = Array.from(e.querySelectorAll('img[alt]')).map((i) => i.alt).join(' ');
    return ((e.innerText || e.textContent || '') + ' ' + t + ' ' + (e.title || '')).trim();
  };
  const desc = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '') + ' ' + e.outerHTML.slice(0, 90);
  const semNome = Array.from(document.querySelectorAll('button, a[href], [role="button"]')).filter((e) => !e.closest('[hidden]') && !nomeDe(e)).map(desc);
  // contraste: cor do texto contra a primeira cor de fundo opaca dos ancestrais
  const rgb = (c) => { const k = c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); if (k) return { r: k[1] * 255, g: k[2] * 255, b: k[3] * 255, a: k[4] ? +k[4] : 1 }; const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const fundo = (e) => { for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage && s.backgroundImage !== 'none') return null; /* imagem ou degradê: não dá para medir */ const c = rgb(s.backgroundColor); if (c && c.a > 0.95) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const baixos = [];
  const vistos = new Set();
  document.querySelectorAll('body *').forEach((e) => {
    if (!Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) return;
    if (!visivel(e) || e.closest('[aria-hidden="true"]')) return;
    const s = getComputedStyle(e);
    const c = rgb(s.color), f = fundo(e);
    if (!c || !f || c.a < 0.95) return;
    const l1 = lum(c), l2 = lum(f), k = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const grande = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
    if (k < (grande ? 3 : 4.5)) { const ch = s.color + ' sobre ' + 'rgb(' + f.r + ',' + f.g + ',' + f.b + ') ' + k.toFixed(2); if (!vistos.has(ch)) { vistos.add(ch); baixos.push(ch + ' · ' + desc(e).slice(0, 70)); } else baixos.push(null); }
  });
  const vp = (document.querySelector('meta[name="viewport"]') || {}).content || '';
  return JSON.stringify({ semNome: semNome.length, quais: semNome.slice(0, 12), contrasteBaixo: baixos.length, exemplos: baixos.filter(Boolean).slice(0, 12), zoomBloqueado: /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/.test(vp) }, null, 1);
})()
