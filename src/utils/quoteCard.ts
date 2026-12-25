export interface QuoteCardOptions {
  quote: string;
  note?: string;
  bookTitle: string;
  author: string;
  chapterTitle: string;
  theme: 'parchment' | 'ink' | 'sage';
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  const paragraphs = text.split('\n');

  for (const para of paragraphs) {
    let current = '';
    for (const ch of para) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function generateQuoteCardDataUrl(opts: QuoteCardOptions): string {
  const palette = {
    parchment: {
      bg: '#f6efe0',
      card: '#fdfaf3',
      border: '#dfd2b8',
      text: '#2d2419',
      muted: '#7a6c57',
      accent: '#9c5a2b',
    },
    ink: {
      bg: '#141921',
      card: '#1b222d',
      border: '#2d3748',
      text: '#e6e9ef',
      muted: '#8d99ae',
      accent: '#d6a461',
    },
    sage: {
      bg: '#dce9da',
      card: '#eef5ed',
      border: '#bdd2ba',
      text: '#1f3022',
      muted: '#556e59',
      accent: '#2c6e49',
    },
  }[opts.theme];

  const width = 900;
  const paddingX = 96;
  const contentWidth = width - paddingX * 2;
  const dpr = 2;

  // Measure pass
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;
  mCtx.font = '32px "Songti SC", "Noto Serif SC", Georgia, serif';
  const quoteLines = wrapText(mCtx, opts.quote.trim(), contentWidth);

  let noteLines: string[] = [];
  if (opts.note?.trim()) {
    mCtx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif';
    noteLines = wrapText(mCtx, opts.note.trim(), contentWidth - 36);
  }

  const quoteHeight = quoteLines.length * 54;
  const noteHeight = noteLines.length > 0 ? noteLines.length * 38 + 56 : 0;
  const height = Math.max(680, 320 + quoteHeight + noteHeight + 170);

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  // Outer background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Inner card
  const inset = 42;
  ctx.fillStyle = palette.card;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(inset, inset, width - inset * 2, height - inset * 2, 24);
  ctx.fill();
  ctx.stroke();

  // Decorative quotation mark
  ctx.fillStyle = palette.accent;
  ctx.globalAlpha = 0.25;
  ctx.font = 'bold 120px Georgia, serif';
  ctx.fillText('“', paddingX - 10, 175);
  ctx.globalAlpha = 1;

  // Brand header
  ctx.fillStyle = palette.muted;
  ctx.font = '500 20px "PingFang SC", sans-serif';
  ctx.fillText('墨韵阅读 · 书摘金句', paddingX, 118);

  // Quote text
  let y = 215;
  ctx.fillStyle = palette.text;
  ctx.font = '32px "Songti SC", "Noto Serif SC", Georgia, serif';
  for (const line of quoteLines) {
    ctx.fillText(line, paddingX, y);
    y += 54;
  }

  // Optional user note
  if (noteLines.length > 0) {
    y += 18;
    const boxHeight = noteLines.length * 38 + 34;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(paddingX, y, 4, boxHeight);

    ctx.fillStyle = palette.muted;
    ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif';
    let ny = y + 32;
    for (const line of noteLines) {
      ctx.fillText(line, paddingX + 24, ny);
      ny += 38;
    }
    y += boxHeight + 24;
  }

  // Divider line
  const footerY = height - 145;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(paddingX, footerY);
  ctx.lineTo(width - paddingX, footerY);
  ctx.stroke();

  // Book title & author
  ctx.fillStyle = palette.text;
  ctx.font = '600 26px "Songti SC", "Noto Serif SC", serif';
  ctx.fillText(`《${opts.bookTitle}》`, paddingX, footerY + 46);

  ctx.fillStyle = palette.muted;
  ctx.font = '20px "PingFang SC", sans-serif';
  const sub = `${opts.author}  ·  ${opts.chapterTitle}`.slice(0, 44);
  ctx.fillText(sub, paddingX, footerY + 80);

  // Date & Seal stamp on right
  const today = new Date().toISOString().slice(0, 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.muted;
  ctx.font = '18px "PingFang SC", sans-serif';
  ctx.fillText(today, width - paddingX, footerY + 78);

  // Red/accent seal
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(width - paddingX - 44, footerY + 18, 44, 44);
  ctx.fillStyle = palette.accent;
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px "Songti SC", serif';
  ctx.fillText('墨韵', width - paddingX - 22, footerY + 47);

  return canvas.toDataURL('image/png');
}
