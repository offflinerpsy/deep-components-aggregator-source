import * as cheerio from 'cheerio';

const ALLOWED_TAGS = new Set(['a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'code', 'del', 'div', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li', 'mark', 'ol', 'p', 'pre', 's', 'small', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul']);
const ALLOWED_ATTRS = new Set(['alt', 'aria-label', 'class', 'colspan', 'height', 'href', 'id', 'rel', 'rowspan', 'src', 'target', 'title', 'width']);
const BLOCKED_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template']);

function decodedScheme(value) {
  return String(value ?? '')
    .replace(/&#(?:x([0-9a-f]+)|([0-9]+));?/gi, (_all, hex, decimal) => String.fromCodePoint(parseInt(hex || decimal, hex ? 16 : 10)))
    .replace(/[\u0000-\u0020\u007f]+/g, '')
    .toLowerCase();
}

function safeUrl(value, attribute) {
  const normalized = decodedScheme(value);
  if (!normalized || normalized.startsWith('/') || normalized.startsWith('./') || normalized.startsWith('../') || normalized.startsWith('#')) return true;
  if (attribute === 'src') return /^https?:\/\//.test(normalized);
  return /^(https?:\/\/|mailto:|tel:)/.test(normalized);
}

export function sanitizeCmsHtml(value) {
  const $ = cheerio.load(String(value ?? ''), { decodeEntities: false }, false);
  $('*').each((_index, node) => {
    const tag = String(node.tagName || '').toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      if (BLOCKED_CONTENT.has(tag)) $(node).remove();
      else $(node).replaceWith($(node).contents());
      return;
    }
    for (const attribute of Object.keys(node.attribs || {})) {
      const name = attribute.toLowerCase();
      const rawValue = node.attribs[attribute];
      if (!ALLOWED_ATTRS.has(name) || name.startsWith('on') || name === 'style') {
        $(node).removeAttr(attribute);
        continue;
      }
      if ((name === 'href' || name === 'src') && !safeUrl(rawValue, name)) $(node).removeAttr(attribute);
    }
    if (tag === 'a' && $(node).attr('target') === '_blank') {
      const rel = new Set(String($(node).attr('rel') || '').split(/\s+/).filter(Boolean));
      rel.add('noopener'); rel.add('noreferrer');
      $(node).attr('rel', [...rel].join(' '));
    }
  });
  return $.root().html() || '';
}

export function sanitizeCmsText(value, maxLength = 512) {
  const $ = cheerio.load(sanitizeCmsHtml(value), { decodeEntities: false }, false);
  return $.text().replace(/\s+/g, ' ').trim().slice(0, maxLength);
}
