'use strict';
/* Small, dependency-free Markdown renderer: headings, paragraphs, bold/italic,
   inline code, fenced code, links, images, blockquotes, lists, rules. */

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function inline(src) {
  const codes = [];
  let s = String(src).replace(/`([^`]+)`/g, (m, c) => {
    codes.push(c);
    return '\u0000' + (codes.length - 1) + '\u0000';
  });
  s = esc(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) =>
    '<img src="' + url + '" alt="' + alt + '" loading="lazy" decoding="async">');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) =>
    '<a href="' + url + '" rel="noopener">' + text + '</a>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => '<code>' + esc(codes[Number(i)]) + '</code>');
  return s;
}

function render(md) {
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i++; continue; }

    const fence = line.match(/^```(\S*)\s*$/);
    if (fence) {
      const lang = fence[1];
      const buf = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) { buf.push(lines[i]); i++; }
      i++;
      out.push('<pre class="code"' + (lang ? ' data-lang="' + esc(lang) + '"' : '') + '><code>' + esc(buf.join('\n')) + '</code></pre>');
      continue;
    }

    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      out.push('<h' + level + '>' + inline(h[2].trim()) + '</h' + level + '>');
      i++;
      continue;
    }

    if (/^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$/.test(line.trim())) { out.push('<hr>'); i++; continue; }

    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, '')); i++; }
      out.push('<blockquote>' + render(buf.join('\n')) + '</blockquote>');
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const buf = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) { buf.push(lines[i].replace(/^[-*]\s+/, '')); i++; }
      out.push('<ul>' + buf.map(t => '<li>' + inline(t) + '</li>').join('') + '</ul>');
      continue;
    }

    if (/^\d+[.)]\s+/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i])) { buf.push(lines[i].replace(/^\d+[.)]\s+/, '')); i++; }
      out.push('<ol>' + buf.map(t => '<li>' + inline(t) + '</li>').join('') + '</ol>');
      continue;
    }

    const only = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/);
    if (only) {
      out.push('<figure><img src="' + only[2] + '" alt="' + only[1] + '" loading="lazy" decoding="async">' +
        (only[1] ? '<figcaption>' + inline(only[1]) + '</figcaption>' : '') + '</figure>');
      i++;
      continue;
    }

    const buf = [];
    while (i < lines.length && lines[i].trim() &&
           !/^(#{1,4}\s|```|>\s?|[-*]\s|\d+[.)]\s)/.test(lines[i]) &&
           !/^(\*\s*){3,}$|^(-\s*){3,}$/.test(lines[i].trim())) {
      buf.push(lines[i].trim());
      i++;
    }
    out.push('<p>' + inline(buf.join(' ')) + '</p>');
  }

  return out.join('\n');
}

function plain(md) {
  return String(md)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = { render, inline, plain, esc };
