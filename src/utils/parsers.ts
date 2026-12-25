import JSZip from 'jszip';
import type { Book, BookContentRecord, BookFormat, Chapter } from '../types';
import { COVER_PALETTES } from '../constants/themes';

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 9)}`;
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function createCoverStyle(seed: string): Book['coverStyle'] {
  const h = hashString(seed);
  const patterns: Book['coverStyle']['pattern'][] = [
    'minimal',
    'frame',
    'band',
    'arch',
  ];
  return {
    paletteIndex: h % COVER_PALETTES.length,
    pattern: patterns[h % patterns.length],
  };
}

/* ---------------- Encoding Detection & Decoding ---------------- */

export const ENCODING_OPTIONS = [
  { value: 'auto', label: '自动识别（推荐）' },
  { value: 'utf-8', label: 'UTF-8' },
  { value: 'gb18030', label: 'GB18030 / GBK（中文常见）' },
  { value: 'big5', label: 'Big5（繁体中文）' },
  { value: 'utf-16le', label: 'UTF-16 LE' },
  { value: 'utf-16be', label: 'UTF-16 BE' },
];

export function decodeBufferWithEncoding(
  buffer: ArrayBuffer,
  preferredEncoding = 'auto'
): { text: string; encoding: string } {
  const bytes = new Uint8Array(buffer);

  if (preferredEncoding && preferredEncoding !== 'auto') {
    try {
      const decoder = new TextDecoder(preferredEncoding, { fatal: false });
      return { text: decoder.decode(bytes), encoding: preferredEncoding };
    } catch {
      // Fallback below
    }
  }

  // Check BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-16le' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-16be' };
  }

  // Strict UTF-8 check
  try {
    const utf8Text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: utf8Text, encoding: 'utf-8' };
  } catch {
    // Not valid UTF-8 -> most Chinese novels are GB18030 / GBK
    try {
      const gbText = new TextDecoder('gb18030', { fatal: false }).decode(bytes);
      return { text: gbText, encoding: 'gb18030' };
    } catch {
      return { text: new TextDecoder('utf-8', { fatal: false }).decode(bytes), encoding: 'utf-8' };
    }
  }
}

/* ---------------- Filename & Metadata Heuristics ---------------- */

function parseMetadataFromFileName(fileName: string): {
  title: string;
  author: string;
} {
  const base = fileName.replace(/\.(txt|epub|md|markdown|html|htm)$/i, '').trim();

  // Pattern: 《书名》作者：xxx
  const bracketMatch = base.match(/《([^》]+)》.*?(?:作者[:：\s]*)?(.+)?$/);
  if (bracketMatch) {
    const title = bracketMatch[1].trim();
    const authorRaw = (bracketMatch[2] || '')
      .replace(/^[\s\-_—·|（(【\[]+|[\s\-_—·|）)】\]]+$/g, '')
      .replace(/^(?:作者|著|by)[:：\s]*/i, '')
      .trim();
    return { title, author: authorRaw || '佚名' };
  }

  // Pattern: 书名 - 作者 or 书名_作者
  const dashMatch = base.match(/^(.+?)\s*[-—_·|]\s*(.+)$/);
  if (dashMatch && dashMatch[1].length >= 1 && dashMatch[2].length <= 24) {
    const part2 = dashMatch[2].replace(/^(?:作者|著|by)[:：\s]*/i, '').trim();
    if (!/^(?:全本|完结|精校|校对|无错|完整版|TXT)$/i.test(part2)) {
      return { title: dashMatch[1].trim(), author: part2 || '佚名' };
    }
  }

  // Clean noise tags like (精校版) [完结]
  const cleanTitle = base
    .replace(/[\[(（【](?:完结|全本|精校版?|校对版?|无错版?|TXT|EPUB)[\])）】]/gi, '')
    .trim();

  return { title: cleanTitle || base || '未命名书籍', author: '佚名' };
}

function extractMetaFromOpeningText(
  text: string,
  fallbackTitle: string,
  fallbackAuthor: string
): { title: string; author: string; description: string } {
  const head = text.slice(0, 1500);
  const lines = head.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  let title = fallbackTitle;
  let author = fallbackAuthor;
  let description = '';

  for (const line of lines.slice(0, 16)) {
    const tMatch = line.match(/^(?:书名|書名|Title)[:：\s]+《?([^》]{1,40})》?$/i);
    if (tMatch && tMatch[1].trim()) {
      title = tMatch[1].trim();
    }
    if (author === '佚名') {
      const aMatch = line.match(/^(?:作者|著|Author)[:：\s]+(.{1,30})$/i);
      if (aMatch) {
        author = aMatch[1].trim();
      }
    }
    if (!description) {
      const dMatch = line.match(/^(?:简介|内容简介|作品简介|文案|摘要)[:：\s]+(.+)$/);
      if (dMatch && dMatch[1].trim().length > 6) {
        description = dMatch[1].trim().slice(0, 180);
      }
    }
  }

  if (!description) {
    const previewLines = lines
      .filter((l) => l.length > 14 && !/^(?:第|Chapter|作者|书名)/i.test(l))
      .slice(0, 2)
      .join(' ');
    description = previewLines.slice(0, 160) || '本地导入书籍，点击开始沉浸阅读。';
  }

  return { title, author, description };
}

/* ---------------- TXT Smart Chapter Splitting ---------------- */

const DEFAULT_CHAPTER_PATTERNS: RegExp[] = [
  /^(?:正文\s*)?第\s*[零一二三四五六七八九十百千万两〇0-9]+\s*[章节回卷部篇集折话幕](?:\s|$|[：:·\-—、\u3000])/,
  /^(?:序章|序言|前言|楔子|引子|尾声|终章|后记|番外|外传|附章|卷首语|内容简介)(?:\s|$|[：:·\-—\d])/,
  /^(?:Chapter|CHAPTER|Part|PART|Book|BOOK|Volume|VOLUME|Prologue|Epilogue)\s*[0-9IVXLC]*(?:\s|$|[:.\-—])/,
  /^【第?[零一二三四五六七八九十百千万0-9]+[章节回卷]?[^】]{0,36}】$/,
  /^卷[零一二三四五六七八九十百千万0-9]+\s+.{1,32}$/,
];

function isDefaultChapterHeading(line: string): boolean {
  if (line.length === 0 || line.length > 65) return false;
  // Avoid matching normal dialogue lines
  if (/^[“"「『]/.test(line)) return false;
  return DEFAULT_CHAPTER_PATTERNS.some((re) => re.test(line));
}

function linesToParagraphs(lines: string[]): string[] {
  const result: string[] = [];
  for (const raw of lines) {
    const trimmed = raw.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
    if (trimmed.length > 0) {
      result.push(trimmed);
    }
  }
  return result;
}

export function splitTextIntoChapters(
  rawText: string,
  customSplitRegex?: string
): Chapter[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');

  let customRe: RegExp | null = null;
  if (customSplitRegex && customSplitRegex.trim()) {
    try {
      customRe = new RegExp(customSplitRegex.trim());
    } catch {
      customRe = null;
    }
  }

  const matcher = customRe
    ? (line: string) => line.length > 0 && line.length <= 80 && customRe!.test(line)
    : isDefaultChapterHeading;

  const headingIndices: { lineIndex: number; title: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (matcher(trimmed)) {
      headingIndices.push({ lineIndex: i, title: trimmed });
    }
  }

  // Secondary heuristic: numeric chapter headings like "001 章节名" if no primary headings found
  if (!customRe && headingIndices.length < 2) {
    const numCandidates: { lineIndex: number; title: string }[] = [];
    const numRe = /^(?:0*[1-9]\d{0,3})[、.\s]\s*[^\d\s。！？，,.]{1,28}$/;
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (trimmed.length >= 2 && trimmed.length <= 36 && numRe.test(trimmed)) {
        numCandidates.push({ lineIndex: i, title: trimmed });
      }
    }
    if (numCandidates.length >= 3) {
      headingIndices.push(...numCandidates);
    }
  }

  const chapters: Chapter[] = [];

  if (headingIndices.length >= 1) {
    // Check preface before first chapter
    const prefaceLines = lines.slice(0, headingIndices[0].lineIndex);
    const prefaceParas = linesToParagraphs(prefaceLines);
    const prefaceChars = prefaceParas.reduce((s, p) => s + p.length, 0);
    if (prefaceChars > 60) {
      chapters.push({
        id: generateId('ch'),
        index: 0,
        title: '前言 / 序幕',
        paragraphs: prefaceParas,
        charCount: prefaceChars,
      });
    }

    for (let i = 0; i < headingIndices.length; i++) {
      const start = headingIndices[i].lineIndex + 1;
      const end =
        i + 1 < headingIndices.length ? headingIndices[i + 1].lineIndex : lines.length;
      const bodyParas = linesToParagraphs(lines.slice(start, end));
      const charCount = bodyParas.reduce((s, p) => s + p.length, 0);
      if (bodyParas.length === 0 && i + 1 < headingIndices.length) {
        // Skip empty table-of-contents lines that duplicate real chapters
        continue;
      }
      chapters.push({
        id: generateId('ch'),
        index: chapters.length,
        title: headingIndices[i].title,
        paragraphs: bodyParas.length > 0 ? bodyParas : ['（本章暂无正文内容）'],
        charCount,
      });
    }
  }

  // Fallback: chunk by character count (~4500 chars per section)
  if (chapters.length === 0) {
    const allParas = linesToParagraphs(lines);
    const CHUNK_SIZE = 4500;
    let bucket: string[] = [];
    let bucketChars = 0;
    let sectionNum = 1;

    for (const para of allParas) {
      bucket.push(para);
      bucketChars += para.length;
      if (bucketChars >= CHUNK_SIZE) {
        chapters.push({
          id: generateId('ch'),
          index: chapters.length,
          title: `第 ${sectionNum} 节`,
          paragraphs: bucket,
          charCount: bucketChars,
        });
        bucket = [];
        bucketChars = 0;
        sectionNum++;
      }
    }
    if (bucket.length > 0 || chapters.length === 0) {
      chapters.push({
        id: generateId('ch'),
        index: chapters.length,
        title: chapters.length === 0 ? '全文' : `第 ${sectionNum} 节`,
        paragraphs: bucket.length > 0 ? bucket : ['（空文档）'],
        charCount: bucketChars,
      });
    }
  }

  return chapters.map((ch, idx) => ({ ...ch, index: idx }));
}

/* ---------------- HTML / Markdown Extraction Helpers ---------------- */

function extractParagraphsFromHtml(html: string): {
  title: string;
  paragraphs: string[];
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  // Remove non-content elements
  doc
    .querySelectorAll('script, style, noscript, svg, nav, header, footer')
    .forEach((el) => el.remove());

  const headingEl = doc.querySelector('h1, h2, h3, title');
  const title = headingEl?.textContent?.trim() || '';

  const paragraphs: string[] = [];
  const blockSelector = 'p, h1, h2, h3, h4, blockquote, li, pre';
  const blocks = Array.from(doc.body.querySelectorAll(blockSelector));

  if (blocks.length > 0) {
    let skippedFirstHeading = false;
    for (const el of blocks) {
      // Skip nested blocks whose parent is already captured
      if (el.parentElement && el.parentElement.closest('p, blockquote, li')) {
        continue;
      }
      const txt = (el.textContent || '')
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!txt) continue;
      if (
        !skippedFirstHeading &&
        title &&
        /^H[1-3]$/.test(el.tagName) &&
        txt === title
      ) {
        skippedFirstHeading = true;
        continue;
      }
      paragraphs.push(txt);
    }
  }

  // Fallback for div-based epub layouts
  if (paragraphs.length === 0) {
    const rawText = doc.body.innerText || doc.body.textContent || '';
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    paragraphs.push(...lines);
  }

  return { title, paragraphs };
}

/* ---------------- EPUB Parser ---------------- */

function resolveZipPath(baseDir: string, relativePath: string): string {
  const cleanRel = decodeURIComponent(relativePath.split('#')[0].split('?')[0]);
  if (!baseDir) return cleanRel.replace(/^\/+/, '');
  const parts = `${baseDir}/${cleanRel}`.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return stack.join('/');
}

async function parseEpubFile(
  file: File,
  buffer: ArrayBuffer,
  category: string
): Promise<{ book: Book; content: BookContentRecord }> {
  const zip = await JSZip.loadAsync(buffer);
  const xmlParser = new DOMParser();

  // 1. Locate OPF via META-INF/container.xml
  const containerFile = zip.file('META-INF/container.xml');
  let opfPath = '';
  if (containerFile) {
    const containerXml = await containerFile.async('text');
    const containerDoc = xmlParser.parseFromString(containerXml, 'application/xml');
    const rootfile = containerDoc.querySelector('rootfile');
    opfPath = rootfile?.getAttribute('full-path') || '';
  }

  if (!opfPath) {
    // Fallback: search for first .opf file
    const opfEntry = Object.keys(zip.files).find((k) => k.toLowerCase().endsWith('.opf'));
    if (!opfEntry) throw new Error('无效的 EPUB 文件：未找到 OPF 元数据目录');
    opfPath = opfEntry;
  }

  const opfFile = zip.file(opfPath);
  if (!opfFile) throw new Error('无法读取 EPUB 的 OPF 文件');

  const opfDir = opfPath.includes('/')
    ? opfPath.slice(0, opfPath.lastIndexOf('/'))
    : '';
  const opfXml = await opfFile.async('text');
  const opfDoc = xmlParser.parseFromString(opfXml, 'application/xml');

  const fallbackMeta = parseMetadataFromFileName(file.name);
  const title =
    opfDoc.querySelector('metadata title, dc\\:title, title')?.textContent?.trim() ||
    fallbackMeta.title;
  const author =
    opfDoc.querySelector('metadata creator, dc\\:creator, creator')?.textContent?.trim() ||
    fallbackMeta.author;
  const descriptionRaw =
    opfDoc
      .querySelector('metadata description, dc\\:description, description')
      ?.textContent?.trim() || '';
  const description = descriptionRaw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);

  // 2. Parse manifest
  const manifestMap = new Map<
    string,
    { href: string; mediaType: string; properties: string }
  >();
  let ncxHref = '';
  let navHref = '';
  let coverId = '';

  const coverMeta = Array.from(opfDoc.querySelectorAll('meta')).find(
    (m) => m.getAttribute('name')?.toLowerCase() === 'cover'
  );
  if (coverMeta) {
    coverId = coverMeta.getAttribute('content') || '';
  }

  let coverHref = '';
  let coverMediaType = 'image/jpeg';

  Array.from(opfDoc.querySelectorAll('manifest item')).forEach((item) => {
    const id = item.getAttribute('id') || '';
    const href = item.getAttribute('href') || '';
    const mediaType = item.getAttribute('media-type') || '';
    const properties = item.getAttribute('properties') || '';
    if (!id || !href) return;
    manifestMap.set(id, { href, mediaType, properties });

    if (mediaType === 'application/x-dtbncx+xml' || href.toLowerCase().endsWith('.ncx')) {
      ncxHref = href;
    }
    if (properties.split(/\s+/).includes('nav')) {
      navHref = href;
    }
    if (
      (coverId && id === coverId) ||
      properties.split(/\s+/).includes('cover-image') ||
      (!coverHref &&
        mediaType.startsWith('image/') &&
        /cover/i.test(`${id} ${href}`))
    ) {
      coverHref = href;
      coverMediaType = mediaType || 'image/jpeg';
    }
  });

  // 3. Extract cover image as Data URL
  let coverUrl: string | undefined;
  if (coverHref) {
    const resolvedCover = resolveZipPath(opfDir, coverHref);
    const coverEntry = zip.file(resolvedCover);
    if (coverEntry) {
      try {
        const base64 = await coverEntry.async('base64');
        coverUrl = `data:${coverMediaType};base64,${base64}`;
      } catch {
        coverUrl = undefined;
      }
    }
  }

  // 4. Parse TOC map (href -> chapter title)
  const tocTitles = new Map<string, string>();
  if (navHref) {
    const resolvedNav = resolveZipPath(opfDir, navHref);
    const navFile = zip.file(resolvedNav);
    if (navFile) {
      const navHtml = await navFile.async('text');
      const navDoc = xmlParser.parseFromString(navHtml, 'text/html');
      const navDir = resolvedNav.includes('/')
        ? resolvedNav.slice(0, resolvedNav.lastIndexOf('/'))
        : '';
      navDoc.querySelectorAll('nav a[href], a[href]').forEach((a) => {
        const href = a.getAttribute('href') || '';
        const label = a.textContent?.trim() || '';
        if (href && label) {
          const target = resolveZipPath(navDir, href);
          if (!tocTitles.has(target)) tocTitles.set(target, label);
        }
      });
    }
  }
  if (ncxHref) {
    const resolvedNcx = resolveZipPath(opfDir, ncxHref);
    const ncxFile = zip.file(resolvedNcx);
    if (ncxFile) {
      const ncxXml = await ncxFile.async('text');
      const ncxDoc = xmlParser.parseFromString(ncxXml, 'application/xml');
      const ncxDir = resolvedNcx.includes('/')
        ? resolvedNcx.slice(0, resolvedNcx.lastIndexOf('/'))
        : '';
      ncxDoc.querySelectorAll('navPoint').forEach((np) => {
        const label = np.querySelector('navLabel text')?.textContent?.trim() || '';
        const src = np.querySelector('content')?.getAttribute('src') || '';
        if (label && src) {
          const target = resolveZipPath(ncxDir, src);
          if (!tocTitles.has(target)) tocTitles.set(target, label);
        }
      });
    }
  }

  // 5. Read spine chapters in order
  const spineItems = Array.from(opfDoc.querySelectorAll('spine itemref'));
  const chapters: Chapter[] = [];

  for (const itemref of spineItems) {
    const idref = itemref.getAttribute('idref');
    if (!idref) continue;
    const item = manifestMap.get(idref);
    if (!item) continue;
    if (
      item.mediaType &&
      !item.mediaType.includes('html') &&
      !item.mediaType.includes('xml')
    ) {
      continue;
    }

    const fullPath = resolveZipPath(opfDir, item.href);
    const entry = zip.file(fullPath);
    if (!entry) continue;

    const html = await entry.async('text');
    const extracted = extractParagraphsFromHtml(html);
    const charCount = extracted.paragraphs.reduce((s, p) => s + p.length, 0);
    if (charCount === 0) continue;

    const chTitle =
      tocTitles.get(fullPath) ||
      extracted.title ||
      `第 ${chapters.length + 1} 章`;

    chapters.push({
      id: generateId('ch'),
      index: chapters.length,
      title: chTitle,
      paragraphs: extracted.paragraphs,
      charCount,
    });
  }

  if (chapters.length === 0) {
    throw new Error('EPUB 中未解析到有效文本内容（可能是纯图片扫描版 EPUB）');
  }

  const totalChars = chapters.reduce((sum, c) => sum + c.charCount, 0);
  const bookId = generateId('book');
  const now = Date.now();

  const book: Book = {
    id: bookId,
    title,
    author,
    description:
      description ||
      chapters[0]?.paragraphs.slice(0, 2).join(' ').slice(0, 150) ||
      'EPUB 电子书',
    format: 'epub',
    fileName: file.name,
    fileSize: file.size,
    coverUrl,
    coverStyle: createCoverStyle(title + author),
    totalChapters: chapters.length,
    totalChars,
    currentChapterIndex: 0,
    chapterProgress: 0,
    overallProgress: 0,
    category,
    pinned: false,
    finished: false,
    addedAt: now,
    lastReadAt: now,
    readSeconds: 0,
  };

  return {
    book,
    content: { bookId, chapters },
  };
}

/* ---------------- Markdown Parser ---------------- */

function parseMarkdownChapters(md: string): Chapter[] {
  const lines = md.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const chapters: Chapter[] = [];
  let currentTitle = '前言';
  let currentLines: string[] = [];

  const flush = () => {
    const paras = currentLines
      .map((l) =>
        l
          .replace(/^>\s*/, '')
          .replace(/\*\*(.*?)\*\*/g, '$1')
          .replace(/\*(.*?)\*/g, '$1')
          .replace(/`(.*?)`/g, '$1')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .trim()
      )
      .filter((l) => l.length > 0 && !/^[-*_]{3,}$/.test(l));

    if (paras.length > 0) {
      chapters.push({
        id: generateId('ch'),
        index: chapters.length,
        title: currentTitle,
        paragraphs: paras,
        charCount: paras.reduce((s, p) => s + p.length, 0),
      });
    }
    currentLines = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      flush();
      currentTitle = headingMatch[1].trim();
    } else {
      currentLines.push(line);
    }
  }
  flush();

  if (chapters.length === 0) {
    return splitTextIntoChapters(md);
  }
  return chapters;
}

/* ---------------- Unified File Entrypoint ---------------- */

export async function parseUploadedFile(
  file: File,
  options?: {
    encoding?: string;
    customSplitRegex?: string;
    category?: string;
  }
): Promise<{ book: Book; content: BookContentRecord }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'txt';
  const category = options?.category || '默认书架';
  const buffer = await file.arrayBuffer();

  if (ext === 'epub') {
    return parseEpubFile(file, buffer, category);
  }

  const decoded = decodeBufferWithEncoding(buffer, options?.encoding || 'auto');
  const fileMeta = parseMetadataFromFileName(file.name);

  let format: BookFormat = 'txt';
  let chapters: Chapter[] = [];
  let title = fileMeta.title;
  let author = fileMeta.author;
  let description = '';

  if (ext === 'md' || ext === 'markdown') {
    format = 'md';
    chapters = parseMarkdownChapters(decoded.text);
    const meta = extractMetaFromOpeningText(decoded.text, title, author);
    title = meta.title;
    author = meta.author;
    description = meta.description;
  } else if (ext === 'html' || ext === 'htm') {
    format = 'html';
    const extracted = extractParagraphsFromHtml(decoded.text);
    title = extracted.title || title;
    const textCombined = extracted.paragraphs.join('\n');
    chapters = splitTextIntoChapters(textCombined, options?.customSplitRegex);
    description = extracted.paragraphs.slice(0, 2).join(' ').slice(0, 160);
  } else {
    format = 'txt';
    chapters = splitTextIntoChapters(decoded.text, options?.customSplitRegex);
    const meta = extractMetaFromOpeningText(decoded.text, title, author);
    title = meta.title;
    author = meta.author;
    description = meta.description;
  }

  const totalChars = chapters.reduce((sum, ch) => sum + ch.charCount, 0);
  const bookId = generateId('book');
  const now = Date.now();

  const book: Book = {
    id: bookId,
    title,
    author,
    description,
    format,
    fileName: file.name,
    fileSize: file.size,
    coverStyle: createCoverStyle(title + author),
    totalChapters: chapters.length,
    totalChars,
    currentChapterIndex: 0,
    chapterProgress: 0,
    overallProgress: 0,
    category,
    pinned: false,
    finished: false,
    encoding: decoded.encoding,
    customSplitRegex: options?.customSplitRegex,
    addedAt: now,
    lastReadAt: now,
    readSeconds: 0,
  };

  return {
    book,
    content: {
      bookId,
      chapters,
      rawBuffer: format === 'txt' ? buffer : undefined,
    },
  };
}
