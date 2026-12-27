const ENTIDADES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', iexcl: '¡', iquest: '¿',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ',
};

function deCodigo(n: number): string {
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
}

// JEP escribe entidades sin punto y coma ("efectu&#243 una"), por eso es opcional.
export function decodificar(s: string): string {
  return s
    .replace(/&#x([0-9a-f]{1,6});?/gi, (_, h) => deCodigo(parseInt(h, 16)))
    .replace(/&#(\d{1,7});?/g, (_, d) => deCodigo(Number(d)))
    .replace(/&([a-z]+);/gi, (todo, n) => ENTIDADES[n] ?? todo);
}

export function htmlATexto(html: string): string {
  return decodificar(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<\/?(b|strong|i|em|span|font|a)\b[^>]*>/gi, '')
      .replace(/<[^>]*>/g, ' '),
  );
}

/** Deja una sola línea. Los asteriscos seguidos son una cuenta tapada; los sueltos son negritas. */
export function normalizar(s: string): string {
  return decodificar(s)
    .replace(/\*{2,}/g, 'XXXX')
    .replace(/[*|]/g, ' ')
    .replace(/[\s\u00a0\u200b-\u200d\ufeff]+/g, ' ')
    .trim();
}

/** "51,26", "1.234,56", "1,234.56", "$10" y "2.5" a centavos. */
export function centavos(s: string): number | null {
  const n = s.replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
  if (!/^\d/.test(n)) return null;
  const m = n.match(/^(.*?)(?:[.,](\d{1,2}))?$/);
  if (!m) return null;
  const entero = m[1].replace(/[.,]/g, '');
  if (!/^\d+$/.test(entero)) return null;
  const v = Number(entero) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(v) ? v : null;
}

export function fechaHora(s: string): { fecha: string; hora: string | null } | null {
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}(?::\d{2})?))?/);
  const ec = s.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}(?::\d{2})?))?/);
  const p = iso ? [iso[1], iso[2], iso[3], iso[4]] : ec ? [ec[3], ec[2], ec[1], ec[4]] : null;
  if (!p) return null;
  const fecha = `${p[0]}-${p[1]}-${p[2]}`;
  const d = new Date(`${fecha}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== fecha) return null;
  return { fecha, hora: p[3] ? (p[3].length === 5 ? `${p[3]}:00` : p[3]) : null };
}
