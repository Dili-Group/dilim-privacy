// Builds the Word (.docx) versions of the compliance documents in ../ using the layout rules for
// administrative documents in Nghị định 30/2020/NĐ-CP, Phụ lục I (A4, Times New Roman, margins, national
// motto block, document type + summary, signature, recipients, page number centred at the top from page 2).
// The Markdown files stay the source of truth; this only re-renders them. Exception: the decision text of
// dpo-appointment.md §3 is typed out in decisionBody() to lay it out as a real decision; keep both in sync.
// See ../README.md §6.
//
// Run (docx is a throwaway tool install, not a repo dependency):
//   npm install --prefix /tmp/docx-tool docx@9.15.1
//   NODE_PATH=/tmp/docx-tool/node_modules node compliance/export/build.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const {
  AlignmentType, BorderStyle, Document, Footer, FootnoteReferenceRun, Header, Packer, PageBreak,
  PageNumber, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, VerticalAlign,
  TableLayoutType, WidthType,
} = require('docx');

const SRC = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'docx');
const YEAR = '2026';
const COMPANY = 'Công ty cổ phần DiLi Supplement';
const PLACE = 'TP. Hồ Chí Minh';
const ABBR = 'DILI'; // ký hiệu viết tắt của công ty trong số văn bản
const SIGNER = 'Đặng Thị Trà My'; // Giám đốc, người đại diện theo pháp luật
const FONT = 'Times New Roman';
const MONO = 'Courier New';

// A4 in twips (1 mm ≈ 56.7). Margins: top 20, bottom 20, left 30, right 15 mm.
const PAGE = { w: 11906, h: 16838 };
const MARGIN = { top: 1134, bottom: 1134, left: 1701, right: 850 };
const textWidth = (landscape) => (landscape ? PAGE.h : PAGE.w) - MARGIN.left - MARGIN.right;

const DOCS = [
  { src: 'README.md', nn: '01', slug: '01-bao-cao-tong-hop', short: 'Báo cáo tổng hợp', type: 'BÁO CÁO', abbr: 'BC',
    summary: 'Tổng hợp hồ sơ tuân thủ bảo vệ dữ liệu cá nhân', dropSections: ['6.'] },
  { src: 'ropa.md', nn: '02', slug: '02-danh-muc-hoat-dong-xu-ly', short: 'Danh mục hoạt động xử lý', type: 'BÁO CÁO',
    abbr: 'BC', summary: 'Danh mục hoạt động xử lý dữ liệu cá nhân', landscape: true, tableSize: 20 },
  { src: 'sensitive-data-inventory.md', nn: '03', slug: '03-du-lieu-nhay-cam', short: 'Báo cáo dữ liệu nhạy cảm',
    type: 'BÁO CÁO', abbr: 'BC', summary: 'Rà soát dữ liệu cá nhân nhạy cảm', landscape: true },
  { src: 'dpia.md', nn: '04', slug: '04-danh-gia-tac-dong-xu-ly-dpia', short: 'Báo cáo DPIA', type: 'BÁO CÁO',
    abbr: 'BC', summary: 'Đánh giá tác động xử lý dữ liệu cá nhân', recipients: 'authority' },
  { src: 'tia.md', nn: '05', slug: '05-danh-gia-chuyen-du-lieu-ra-nuoc-ngoai-tia', short: 'Báo cáo TIA',
    type: 'BÁO CÁO', abbr: 'BC', summary: 'Đánh giá tác động chuyển dữ liệu cá nhân xuyên biên giới',
    recipients: 'authority' },
  { src: 'dpo-appointment.md', nn: '06', slug: '06-quyet-dinh-chi-dinh-dpo', short: 'Quyết định chỉ định DPO',
    type: 'QUYẾT ĐỊNH', abbr: 'QĐ', summary: 'Về việc chỉ định bộ phận, nhân sự bảo vệ dữ liệu cá nhân',
    special: 'decision' },
  { src: 'incident-response.md', nn: '07', slug: '07-quy-trinh-xu-ly-su-co', short: 'Quy trình xử lý sự cố',
    type: 'QUY TRÌNH', abbr: 'QT', summary: 'Xử lý sự cố, vi phạm dữ liệu cá nhân' },
  { src: 'processors-dpa.md', nn: '08', slug: '08-ra-soat-ben-xu-ly-dpa', short: 'Báo cáo rà soát bên xử lý',
    type: 'BÁO CÁO', abbr: 'BC', summary: 'Rà soát hợp đồng xử lý dữ liệu với bên xử lý', landscape: true,
    tableSize: 20 },
  { src: 'privacy-notice.md', nn: '09', slug: '09-chinh-sach-quyen-rieng-tu', short: 'Chính sách quyền riêng tư',
    type: 'CHÍNH SÁCH', abbr: 'CS', summary: 'Quyền riêng tư và bảo vệ dữ liệu cá nhân', special: 'notice',
    recipients: 'public' },
  { src: 'retention-schedule.md', nn: '10', slug: '10-quy-dinh-thoi-han-luu-tru', short: 'Quy định thời hạn lưu trữ',
    type: 'QUY ĐỊNH', abbr: 'QyĐ', summary: 'Thời hạn lưu trữ dữ liệu cá nhân', landscape: true, tableSize: 20 },
];

const BY_BASE = Object.fromEntries(DOCS.map((d) => [d.src.replace(/\.md$/, ''), d]));
const docRef = (base) => {
  const d = BY_BASE[base];
  return d ? `${d.short} (văn bản ${d.nn})` : null;
};
// Internal file reference (`dpia.md`, `spec/privacy-api.md`, `dilim-ops/.../SYSTEM-MAP.md`) → readable name.
function mapPathRef(p) {
  if (p === 'spec/privacy-api.md') return 'Đặc tả kỹ thuật privacy-api';
  const base = path.basename(p).replace(/\.md$/, '');
  if (docRef(base)) return docRef(base);
  if (base === 'SYSTEM-MAP') return 'sơ đồ hệ thống nội bộ (SYSTEM-MAP)';
  return `tài liệu nội bộ ${base}`;
}

// Text clean-up for the formal version: issue numbers and repo jargon are not meaningful on paper.
function clean(t) {
  return t
    .replace(/\s*—\s*issue #\d+/g, '')
    .replace(/\s*\((?:issue )?#\d+(?:, #\d+)*(?:, Phase \d+)?\)/g, '')
    .replace(/,\s*issue #\d+/g, '')
    .replace(/,\s*#\d+/g, '')
    .replace(/\s*Theo dõi chung: \S+#\d+\./g, '')
    .replace(/\bissue #\d+/g, '')
    .replace(/ #\d+\b/g, '')
    .replace(/\s*\((?:đề xuất )?sub-issue(?: theo app)?\)/g, '')
    .replace(/`spec\/privacy-api\.md`/g, 'Đặc tả kỹ thuật privacy-api')
    .replace(/\bspec §/g, 'Đặc tả kỹ thuật privacy-api mục ')
    .replace(/§/g, 'mục ')
    .replace(/UNVERIFIED/g, 'CHƯA XÁC MINH')
    .replace(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, '$3/$2/$1')
    .replace(/(?<![`(/\w])([\w-]+)\.md\b(?![`)])/g, (m, base) => docRef(base) || m)
    .replace(/ {2,}/g, ' ');
}

// ---------- Markdown → blocks ----------
const LIST_RE = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
function parseBlocks(lines) {
  const blocks = [];
  let i = 0;
  const isStart = (l) => /^```/.test(l) || /^#{1,6}\s/.test(l) || /^\|/.test(l) || /^>/.test(l) ||
    /^---+\s*$/.test(l) || LIST_RE.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = line.match(/^```(\w*)/))) {
      const body = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
      i++;
      blocks.push({ type: 'code', lang: m[1], lines: body });
    } else if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      blocks.push({ type: 'heading', level: m[1].length, text: m[2] });
      i++;
    } else if (/^\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) {
        const l = lines[i++].trim();
        if (/^\|[\s:|-]+\|$/.test(l)) continue;
        rows.push(l.slice(1, -1).split('|').map((c) => c.trim()));
      }
      blocks.push({ type: 'table', rows });
    } else if (/^>/.test(line)) {
      const body = [];
      while (i < lines.length && /^>/.test(lines[i])) body.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push({ type: 'quote', text: body.join(' ') });
    } else if (/^---+\s*$/.test(line)) {
      i++;
    } else if (LIST_RE.test(line)) {
      const items = [];
      while (i < lines.length && LIST_RE.test(lines[i])) {
        const [, ind, marker, text] = lines[i++].match(LIST_RE);
        let t = text;
        while (i < lines.length && lines[i].trim() && /^\s+/.test(lines[i]) && !LIST_RE.test(lines[i])) {
          t += ' ' + lines[i++].trim();
        }
        items.push({ level: ind.length >= 2 ? 1 : 0, marker, text: t });
      }
      blocks.push({ type: 'list', items });
    } else {
      const body = [line.trim()];
      i++;
      while (i < lines.length && lines[i].trim() && !isStart(lines[i])) body.push(lines[i++].trim());
      blocks.push({ type: 'para', text: body.join(' ') });
    }
  }
  return blocks;
}

// ---------- inline ----------
function makeCtx() {
  return { footnotes: {}, next: 1 };
}
function plainRuns(text, fmt) {
  return text.split(/(\[[^\]]*\])/).filter(Boolean).map((part) =>
    new TextRun({ text: part, font: fmt.font || FONT, size: fmt.size, bold: fmt.bold, italics: fmt.italics,
      highlight: fmt.highlight || (/^\[.*\]$/.test(part) ? 'yellow' : undefined) }));
}
const INLINE_SRC = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|(?<![\w*])\*(?![\s*])([^*]+?)\*(?!\*)/.source;
function inline(text, fmt, ctx) {
  const runs = [];
  let last = 0;
  let m;
  const re = new RegExp(INLINE_SRC, 'g'); // per call: inline() recurses for bold text
  const src = text;
  while ((m = re.exec(src))) {
    if (m.index > last) runs.push(...plainRuns(src.slice(last, m.index), fmt));
    if (m[1] !== undefined) {
      runs.push(...inline(m[1], { ...fmt, bold: true }, ctx));
    } else if (m[2] !== undefined) {
      const code = m[2];
      runs.push(...plainRuns(/\.md$/.test(code) ? mapPathRef(code) : code, fmt));
    } else if (m[5] !== undefined) {
      runs.push(...inline(m[5], { ...fmt, italics: true }, ctx));
    } else {
      const [, , , label, url] = m;
      if (!/^https?:/.test(url)) {
        runs.push(...plainRuns(mapPathRef(url), fmt));
      } else {
        runs.push(...inline(label, fmt, ctx));
        const id = ctx.next++;
        ctx.footnotes[id] = { children: [new Paragraph({ children: [new TextRun({ text: url, font: FONT, size: 20 })] })] };
        runs.push(new FootnoteReferenceRun(id));
      }
    }
    last = m.index + m[0].length;
  }
  if (last < src.length) runs.push(...plainRuns(src.slice(last), fmt));
  return runs;
}

// ---------- paragraphs ----------
const BODY = 28; // 14 pt
const INDENT = 567; // 1 cm
const bodyPara = (text, ctx, extra = {}) => new Paragraph({
  alignment: AlignmentType.JUSTIFIED,
  indent: { firstLine: INDENT },
  spacing: { after: 120, line: 240 },
  children: inline(clean(text), { size: BODY, ...(extra.fmt || {}) }, ctx),
  ...(extra.para || {}),
});
const centered = (runs, spacing = {}) => new Paragraph({ alignment: AlignmentType.CENTER, spacing, children: runs });
const t = (text, o = {}) => new TextRun({ text, font: FONT, size: BODY, ...o });
const ph = (text, o = {}) => plainRuns(text, { size: BODY, ...o });
// Horizontal rule drawn as the bottom border of an empty paragraph (NĐ 30 lines under the motto, agency, summary).
const rule = (width, avail, spacing = {}) => new Paragraph({
  indent: { left: Math.round((avail - width) / 2), right: Math.round((avail - width) / 2) },
  border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000', space: 1 } },
  spacing: { before: 0, after: 0, ...spacing },
  children: [new TextRun({ text: '', size: 2 })],
});

const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };
const LINE = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const CELL_PAD = 108;

function layoutTable(widths, rows) {
  return new Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: widths,
    borders: NO_BORDERS,
    rows: rows.map((cells) => new TableRow({
      children: cells.map((children, j) => new TableCell({
        width: { size: widths[j], type: WidthType.DXA }, borders: { top: NONE, bottom: NONE, left: NONE, right: NONE },
        children,
      })),
    })),
  });
}

// Quốc hiệu, tiêu ngữ, tên cơ quan, số ký hiệu, địa danh và ngày tháng (NĐ 30 ô 1–4).
function headerBlock(doc, tw) {
  const left = Math.round(tw * 0.36);
  const right = tw - left;
  const lw = left - 2 * CELL_PAD;
  const rw = right - 2 * CELL_PAD;
  const motto = 3550; // ≈ width of "Độc lập - Tự do - Hạnh phúc" at 13 pt bold
  return layoutTable([left, right], [
    [
      [centered(ph(COMPANY.toUpperCase(), { size: 26, bold: true })), rule(1300, lw, { after: 60 })],
      [
        centered([t('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { size: 24, bold: true })]),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          indent: { left: Math.round((rw - motto) / 2), right: Math.round((rw - motto) / 2) },
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000', space: 1 } },
          children: [t('Độc lập - Tự do - Hạnh phúc', { size: 26, bold: true })],
        }),
      ],
    ],
    [
      [centered([t('Số: …/', { size: 26 }), t(`${doc.abbr}-${ABBR}`, { size: 26 })], { before: 120 })],
      [centered([t(`${PLACE}, ngày … tháng … năm ${YEAR}`, { italics: true })], { before: 120 })],
    ],
  ]);
}

function titleBlock(type, summary, tw, after = []) {
  return [
    centered([t(type, { bold: true })], { before: 360 }),
    centered(ph(summary, { bold: true })),
    ...after,
    rule(2000, tw, { after: 240 }),
  ];
}

const RECIPIENTS = {
  internal: ['Ban Giám đốc;', 'Bộ phận bảo vệ dữ liệu cá nhân;', 'Lưu: VT, hồ sơ tuân thủ.'],
  authority: ['Cục An ninh mạng và phòng, chống tội phạm sử dụng công nghệ cao - Bộ Công an (qua Cổng dịch vụ công quốc gia);',
    'Ban Giám đốc;', 'Bộ phận bảo vệ dữ liệu cá nhân;', 'Lưu: VT, hồ sơ tuân thủ.'],
  public: ['Đăng trên trang thông tin điện tử, ứng dụng của Công ty;', 'Các bộ phận;', 'Lưu: VT, hồ sơ tuân thủ.'],
  decision: ['Như Điều 5;', 'Lưu: VT, hồ sơ tuân thủ.'],
};
function signatureBlock(tw, recipients) {
  const left = Math.round(tw * 0.45);
  return layoutTable([left, tw - left], [[
    [
      new Paragraph({ spacing: { before: 240 }, children: [t('Nơi nhận:', { size: 24, bold: true, italics: true })] }),
      ...recipients.map((r) => new Paragraph({ children: [t(`- ${r}`, { size: 22 })] })),
    ],
    [
      centered([t('GIÁM ĐỐC', { bold: true })], { before: 240 }),
      ...Array.from({ length: 4 }, () => new Paragraph({ children: [t('')] })),
      centered([t(SIGNER, { bold: true })]),
    ],
  ]]);
}

// ---------- tables ----------
// Each column first gets room for its longest word (capped at 12 characters, so codes like "CRM-01" or
// "R01" never break), the rest of the width is shared by how much text the column holds.
function columnWidths(rows, tw, size) {
  const n = rows[0].length;
  const plain = (s) => (s || '').replace(/\]\([^)]*\)|[`*]/g, '');
  const charTw = size * 5.5;
  const min = Array.from({ length: n }, (_, j) => {
    const words = rows.flatMap((r) => plain(r[j]).split(/\s+/));
    return Math.round((Math.min(12, Math.max(1, ...words.map((w) => w.length))) + 1) * charTw + 2 * 80 + 40);
  });
  const score = Array.from({ length: n }, (_, j) => {
    const lens = rows.slice(1).map((r) => plain(r[j]).length);
    const avg = lens.reduce((a, b) => a + b, 0) / Math.max(lens.length, 1);
    const max = Math.max(0, ...lens);
    return Math.min(0.5 * avg + 0.5 * Math.min(max, 70), 45);
  });
  const spare = Math.max(0, tw - min.reduce((a, b) => a + b, 0));
  const total = score.reduce((a, b) => a + b, 0) || 1;
  const w = min.map((m, j) => m + Math.floor((score[j] / total) * spare));
  w[n - 1] += tw - w.reduce((a, b) => a + b, 0);
  return w;
}
function renderTable(rows, tw, size, ctx) {
  const drop = rows[0].map((h, j) => (h === 'Issue' ? j : -1)).filter((j) => j >= 0);
  rows = rows.map((r) => r.filter((_, j) => !drop.includes(j)));
  const fileCol = rows[0].indexOf('Tệp');
  if (fileCol >= 0) {
    rows = rows.map((r, i) => (i === 0 ? r : r.map((c, j) => (j !== fileCol ? c : c.split(/,\s*/).map((tok) => {
      const m = tok.match(/^\[`?([\w-]+)\.md`?\]\([^)]*\)$/) || tok.match(/^`?([\w-]+?)(?:\.md)?`?$/);
      return m && docRef(m[1]) ? docRef(m[1]) : tok;
    }).join('; ')))));
  }
  const widths = columnWidths(rows, tw, size);
  const cell = (text, j, head) => new TableCell({
    width: { size: widths[j], type: WidthType.DXA },
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    verticalAlign: head ? VerticalAlign.CENTER : VerticalAlign.TOP,
    shading: head ? { type: ShadingType.CLEAR, fill: 'E7E6E6', color: 'auto' } : undefined,
    children: [new Paragraph({
      alignment: head ? AlignmentType.CENTER : AlignmentType.LEFT,
      children: inline(clean(text), { size, bold: head || undefined }, ctx),
    })],
  });
  return new Table({
    width: { size: tw, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED, // keep the computed widths; long identifiers wrap instead of widening the table
    borders: { top: LINE, bottom: LINE, left: LINE, right: LINE, insideHorizontal: LINE, insideVertical: LINE },
    rows: rows.map((r, i) => new TableRow({
      tableHeader: i === 0, cantSplit: false,
      children: r.map((c, j) => cell(c, j, i === 0)),
    })),
  });
}

// ---------- blocks → docx ----------
// extra: run formatting added to all body text (used to highlight internal notes).
function render(blocks, doc, ctx, extra = {}) {
  const tw = textWidth(doc.landscape);
  const size = doc.tableSize || 24;
  const out = [];
  for (const b of blocks) {
    if (b.type === 'heading') {
      out.push(new Paragraph({
        keepNext: true, indent: { firstLine: INDENT }, spacing: { before: 200, after: 120 },
        children: inline(clean(b.text), { size: BODY, bold: true, italics: b.level >= 3 || undefined, ...extra }, ctx),
      }));
    } else if (b.type === 'para') {
      out.push(bodyPara(b.text, ctx, { fmt: extra }));
    } else if (b.type === 'quote') {
      out.push(bodyPara(b.text, ctx, { fmt: { italics: true, ...extra } }));
    } else if (b.type === 'list') {
      for (const it of b.items) {
        const marker = /\d/.test(it.marker) ? it.marker : '-';
        out.push(new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          indent: { firstLine: INDENT + it.level * INDENT },
          spacing: { after: 80, line: 240 },
          children: [t(`${marker} `), ...inline(clean(it.text), { size: BODY, ...extra }, ctx)],
        }));
      }
    } else if (b.type === 'table') {
      out.push(renderTable(b.rows, tw, size, ctx));
      out.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
    } else if (b.type === 'code' && b.lang === 'text') {
      // Letter templates: boxed, same font as the body.
      const paras = b.lines.map((l, k) => new Paragraph({
        alignment: k === 0 ? AlignmentType.CENTER : AlignmentType.LEFT,
        spacing: { after: 40 },
        children: inline(clean(l.trim()), { size: 26, bold: k === 0 || undefined }, ctx),
      }));
      out.push(new Table({
        width: { size: tw, type: WidthType.DXA }, columnWidths: [tw],
        borders: { top: LINE, bottom: LINE, left: LINE, right: LINE, insideHorizontal: NONE, insideVertical: NONE },
        rows: [new TableRow({ children: [new TableCell({ width: { size: tw, type: WidthType.DXA },
          margins: { top: 120, bottom: 120, left: 160, right: 160 }, children: paras })] })],
      }));
      out.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
    } else if (b.type === 'code' && !b.lang) {
      // ASCII diagrams need a monospaced font to keep their alignment.
      for (const l of b.lines) {
        out.push(new Paragraph({ spacing: { after: 0, line: 240 },
          children: [new TextRun({ text: l, font: MONO, size: 15 })] }));
      }
      out.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
    } else if (b.type === 'code') {
      throw new Error(`${doc.src}: no rendering for a \`\`\`${b.lang} block`);
    }
  }
  return out;
}

// Splits a Markdown file (banner + H1 removed) into its "## " sections.
function sections(md) {
  const lines = md.split('\n');
  const start = lines.findIndex((l) => /^# /.test(l));
  const body = lines.slice(start + 1);
  const res = [{ head: null, lines: [] }];
  for (const l of body) {
    if (/^## /.test(l)) res.push({ head: l.replace(/^## /, ''), lines: [l] });
    else res[res.length - 1].lines.push(l);
  }
  return res;
}

function standardBody(doc, md, ctx) {
  let secs = sections(md);
  if (doc.dropSections) secs = secs.filter((s) => !doc.dropSections.some((p) => s.head && s.head.startsWith(p)));
  let lines = secs.flatMap((s) => s.lines);
  let notes = [];
  if (doc.special === 'notice') {
    // The implementer notes (up to the first rule) hold the conditions for publishing: keep them, highlighted, so
    // the signer sees them; they are deleted before publication. The yaml header is dropped.
    const hr = lines.findIndex((l) => /^---+\s*$/.test(l));
    notes = parseBlocks(lines.slice(0, hr)).filter((b) => b.type !== 'code');
    notes.unshift({ type: 'para', text: '**GHI CHÚ NỘI BỘ — XÓA PHẦN TÔ VÀNG NÀY TRƯỚC KHI KÝ, CÔNG BỐ.**' });
    lines = lines.slice(hr + 1).map((l) => l.replace(/\s*\(`[a-z_]+`(?:, `[a-z_]+`)*\)/g, ''));
  }
  const blocks = parseBlocks(lines);
  // NĐ 30: the content ends with "./."; attach it to the last sentence when the document ends in text.
  const last = blocks[blocks.length - 1];
  const end = (s) => s.replace(/\.?\s*$/, './.');
  if (last.type === 'para') last.text = end(last.text);
  else if (last.type === 'list') last.items[last.items.length - 1].text = end(last.items[last.items.length - 1].text);
  else blocks.push({ type: 'para', text: './.' });
  return [...render(notes, doc, ctx, { highlight: 'yellow' }), ...render(blocks, doc, ctx)];
}

function decisionBody(doc, md, ctx, tw) {
  const secs = sections(md);
  const sec = (n) => secs.find((s) => s.head && s.head.startsWith(`${n}.`));
  const p = (runs, o = {}) => new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { firstLine: INDENT },
    spacing: { after: 120, line: 240 }, children: runs, ...o });
  const art = (n, text) => p([t(`Điều ${n}. `, { bold: true }), ...ph(text)]);
  const item = (text) => p(ph(text), { spacing: { after: 60, line: 240 } });
  const annex = (no, title) => [
    new Paragraph({ children: [new PageBreak()] }),
    centered([t(`PHỤ LỤC ${no}`, { bold: true })]),
    centered([t(title, { bold: true })]),
    centered([t(`(Kèm theo Quyết định số …/QĐ-${ABBR}`, { italics: true }),
      t(` ngày … tháng … năm ${YEAR} của Giám đốc ${COMPANY}`, { italics: true }),
      t(')', { italics: true })]),
    rule(2000, tw, { after: 240 }),
  ];
  const can = (text) => p(ph(text, { italics: true }), { spacing: { after: 60, line: 240 } });
  return [
    centered([t(`GIÁM ĐỐC ${COMPANY.toUpperCase()}`, { bold: true })], { after: 240 }),
    can('Căn cứ Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15;'),
    can('Căn cứ Nghị định số 356/2025/NĐ-CP ngày 31 tháng 12 năm 2025 của Chính phủ quy định chi tiết một số điều và biện pháp thi hành Luật Bảo vệ dữ liệu cá nhân [CẦN XÁC NHẬN tên đầy đủ của Nghị định];'),
    can('Căn cứ Nghị định số 392/2026/NĐ-CP ngày 20 tháng 10 năm 2026 của Chính phủ [CẦN XÁC NHẬN tên đầy đủ của Nghị định];'),
    can(`Căn cứ Điều lệ ${COMPANY};`),
    can('Xét năng lực, kinh nghiệm của nhân sự được chỉ định,'),
    centered([t('QUYẾT ĐỊNH:', { bold: true })], { before: 240, after: 240 }),
    art(1, 'Chỉ định:'),
    item('1. Nhân sự bảo vệ dữ liệu cá nhân: Ông/Bà [HỌ TÊN], [CHỨC VỤ], trình độ [ … ], kinh nghiệm [ … năm, lĩnh vực … ].'),
    item('2. Bộ phận bảo vệ dữ liệu cá nhân gồm: [HỌ TÊN — vai trò: kỹ thuật], [HỌ TÊN — vai trò: nhân sự], [HỌ TÊN — vai trò: chăm sóc khách hàng].'),
    item('3. Đầu mối liên hệ công bố: email [privacy@…], điện thoại 0967 752 941, địa chỉ 50 đường số T21, Khu The Manhattan Glory — Dự án Khu dân cư và công viên Phước Thiện, Phường Long Bình, Thành phố Thủ Đức, Thành phố Hồ Chí Minh, Việt Nam.'),
    art(2, 'Nhiệm vụ (theo Điều 14 Nghị định số 356/2025/NĐ-CP):'),
    item('a) Xây dựng, cập nhật chính sách, quy trình, biểu mẫu bảo vệ dữ liệu cá nhân;'),
    item('b) Tiếp nhận, xử lý yêu cầu của chủ thể dữ liệu đúng thời hạn (phản hồi trong 02 ngày làm việc);'),
    item('c) Đánh giá tuân thủ định kỳ; lập, cập nhật hồ sơ đánh giá tác động xử lý dữ liệu cá nhân và hồ sơ đánh giá tác động chuyển dữ liệu cá nhân xuyên biên giới;'),
    item('d) Tiếp nhận, đánh giá, báo cáo sự cố; thông báo cơ quan chuyên trách trong 72 giờ khi có vi phạm;'),
    item('đ) Tổ chức đào tạo, phổ biến cho người lao động;'),
    item('e) Đề xuất, giám sát biện pháp kỹ thuật, tổ chức; phương án ứng phó sự cố;'),
    item('g) Là đầu mối làm việc với cơ quan chuyên trách bảo vệ dữ liệu cá nhân (Bộ Công an).'),
    art(3, 'Quyền hạn:'),
    item('a) Được truy cập thông tin, hệ thống cần thiết để thực hiện nhiệm vụ;'),
    item('b) Được yêu cầu các bộ phận cung cấp thông tin, phối hợp; được đề xuất tạm dừng hoạt động xử lý có nguy cơ vi phạm;'),
    item('c) Báo cáo trực tiếp [CHỨC DANH LÃNH ĐẠO]; không bị xử lý kỷ luật vì thực hiện đúng nhiệm vụ;'),
    item('d) [ … ].'),
    art(4, 'Người được chỉ định ký thỏa thuận bảo mật với Công ty và được Công ty tổ chức đào tạo về bảo vệ dữ liệu cá nhân trong [ … ] ngày kể từ ngày ký.'),
    art(5, 'Quyết định có hiệu lực từ ngày ký. [Các bộ phận liên quan] và người có tên tại Điều 1 chịu trách nhiệm thi hành Quyết định này./.'),
    signatureBlock(tw, RECIPIENTS.decision),
    ...annex('I', 'CƠ SỞ CHỈ ĐỊNH VÀ ĐIỀU KIỆN NĂNG LỰC'),
    ...render(parseBlocks([...sec(1).lines, ...sec(2).lines]), doc, ctx),
    ...annex('II', 'CHƯƠNG TRÌNH ĐÀO TẠO CƠ BẢN VỀ BẢO VỆ DỮ LIỆU CÁ NHÂN'),
    ...render(parseBlocks(sec(4).lines.slice(1)), doc, ctx),
  ];
}

async function build(doc) {
  const md = fs.readFileSync(path.join(SRC, doc.src), 'utf8');
  const tw = textWidth(doc.landscape);
  const ctx = makeCtx();
  let children;
  if (doc.special === 'decision') {
    children = [headerBlock(doc, tw), ...titleBlock(doc.type, doc.summary, tw), ...decisionBody(doc, md, ctx, tw)];
  } else {
    const version = doc.special === 'notice'
      ? [centered([t('(Phiên bản ngày 19/11/2026)', { italics: true })])] : [];
    children = [
      headerBlock(doc, tw), ...titleBlock(doc.type, doc.summary, tw, version), ...standardBody(doc, md, ctx),
      signatureBlock(tw, RECIPIENTS[doc.recipients || 'internal']),
    ];
  }
  const pageNo = new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
    children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 26 })] })] });
  const d = new Document({
    creator: 'DiLiM',
    title: `${doc.type} ${doc.summary}`,
    styles: {
      default: { document: { run: { font: { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT }, size: BODY } } },
      paragraphStyles: [{ id: 'FootnoteText', name: 'footnote text', basedOn: 'Normal',
        run: { font: FONT, size: 20 }, paragraph: { spacing: { after: 0 } } }],
    },
    footnotes: ctx.footnotes,
    sections: [{
      properties: {
        titlePage: true,
        page: {
          size: { width: PAGE.w, height: PAGE.h, orientation: doc.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
          margin: { ...MARGIN, header: 567, footer: 567 },
        },
      },
      headers: { default: pageNo, first: new Header({ children: [] }) },
      footers: { default: new Footer({ children: [] }), first: new Footer({ children: [] }) },
      children,
    }],
  });
  const buf = await Packer.toBuffer(d);
  fs.writeFileSync(path.join(OUT, `${doc.slug}.docx`), buf);
  return `${doc.slug}.docx`;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const doc of DOCS) console.log(await build(doc));
})().catch((e) => { console.error(e); process.exit(1); });
