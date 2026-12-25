import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Book,
  BookContentRecord,
  Bookmark,
  DailyReadingStat,
  Highlight,
  ReadingSettings,
  ReplacementRule,
} from '../types';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from '../constants/themes';

interface ReaderDBSchema extends DBSchema {
  books: {
    key: string;
    value: Book;
    indexes: { 'by-lastRead': number };
  };
  contents: {
    key: string;
    value: BookContentRecord;
  };
  bookmarks: {
    key: string;
    value: Bookmark;
    indexes: { 'by-book': string };
  };
  highlights: {
    key: string;
    value: Highlight;
    indexes: { 'by-book': string };
  };
  stats: {
    key: string;
    value: DailyReadingStat;
  };
  rules: {
    key: string;
    value: ReplacementRule;
  };
}

const DB_NAME = 'moyun-reader-db';
const DB_VERSION = 1;
const SETTINGS_KEY = 'moyun-reader-settings-v1';
const CATEGORIES_KEY = 'moyun-reader-categories-v1';

let dbPromise: Promise<IDBPDatabase<ReaderDBSchema>> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<ReaderDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('books')) {
          const bookStore = db.createObjectStore('books', { keyPath: 'id' });
          bookStore.createIndex('by-lastRead', 'lastReadAt');
        }
        if (!db.objectStoreNames.contains('contents')) {
          db.createObjectStore('contents', { keyPath: 'bookId' });
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          const bmStore = db.createObjectStore('bookmarks', { keyPath: 'id' });
          bmStore.createIndex('by-book', 'bookId');
        }
        if (!db.objectStoreNames.contains('highlights')) {
          const hlStore = db.createObjectStore('highlights', { keyPath: 'id' });
          hlStore.createIndex('by-book', 'bookId');
        }
        if (!db.objectStoreNames.contains('stats')) {
          db.createObjectStore('stats', { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains('rules')) {
          db.createObjectStore('rules', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

/* ---------------- Settings & Categories ---------------- */

export function loadSettings(): ReadingSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: ReadingSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadCategories(): string[] {
  try {
    const raw = localStorage.getItem(CATEGORIES_KEY);
    if (!raw) return [...DEFAULT_CATEGORIES];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return [...DEFAULT_CATEGORIES];
  } catch {
    return [...DEFAULT_CATEGORIES];
  }
}

export function saveCategories(categories: string[]): void {
  try {
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
  } catch {
    // ignore
  }
}

/* ---------------- Instant Synchronous Progress Snapshot ---------------- */

const PROGRESS_SNAPSHOT_KEY = 'moyun-progress-sync-v1';

export interface ProgressSnapshot {
  currentChapterIndex: number;
  chapterProgress: number;
  overallProgress: number;
  pageIndex?: number;
  totalPages?: number;
  lastReadAt: number;
  finished?: boolean;
}

function loadAllProgressSnapshots(): Record<string, ProgressSnapshot> {
  try {
    const raw = localStorage.getItem(PROGRESS_SNAPSHOT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveProgressSnapshotSync(
  bookId: string,
  snapshot: ProgressSnapshot
): void {
  try {
    const all = loadAllProgressSnapshots();
    all[bookId] = snapshot;
    localStorage.setItem(PROGRESS_SNAPSHOT_KEY, JSON.stringify(all));
  } catch {
    // ignore quota errors
  }
}

export function getProgressSnapshotSync(
  bookId: string
): ProgressSnapshot | null {
  const all = loadAllProgressSnapshots();
  return all[bookId] || null;
}

export function deleteProgressSnapshotSync(bookId: string): void {
  try {
    const all = loadAllProgressSnapshots();
    if (bookId in all) {
      delete all[bookId];
      localStorage.setItem(PROGRESS_SNAPSHOT_KEY, JSON.stringify(all));
    }
  } catch {
    // ignore
  }
}

function mergeBookWithSnapshot(
  book: Book,
  snap: ProgressSnapshot | null | undefined
): Book {
  if (!snap || snap.lastReadAt < book.lastReadAt) return book;
  return {
    ...book,
    currentChapterIndex: Math.min(
      Math.max(0, snap.currentChapterIndex),
      Math.max(0, book.totalChapters - 1)
    ),
    chapterProgress: snap.chapterProgress,
    overallProgress: snap.overallProgress,
    lastReadAt: snap.lastReadAt,
    finished: Boolean(book.finished || snap.finished),
  };
}

/* ---------------- Books & Chapters ---------------- */

export async function getAllBooks(): Promise<Book[]> {
  const db = await getDB();
  const books = await db.getAll('books');
  const snapshots = loadAllProgressSnapshots();
  const merged: Book[] = [];
  for (const b of books) {
    const m = mergeBookWithSnapshot(b, snapshots[b.id]);
    if (m !== b) {
      void db.put('books', m);
    }
    merged.push(m);
  }
  return merged;
}

export async function getBook(id: string): Promise<Book | undefined> {
  const db = await getDB();
  const book = await db.get('books', id);
  if (!book) return undefined;
  const m = mergeBookWithSnapshot(book, getProgressSnapshotSync(id));
  if (m !== book) {
    void db.put('books', m);
  }
  return m;
}

export async function saveBookWithContent(
  book: Book,
  content: BookContentRecord
): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['books', 'contents'], 'readwrite');
  await tx.objectStore('books').put(book);
  await tx.objectStore('contents').put(content);
  await tx.done;
}

export async function updateBookMeta(book: Book): Promise<void> {
  const db = await getDB();
  await db.put('books', book);
}

export async function getBookContent(
  bookId: string
): Promise<BookContentRecord | undefined> {
  const db = await getDB();
  return db.get('contents', bookId);
}

export async function updateBookContent(
  content: BookContentRecord
): Promise<void> {
  const db = await getDB();
  await db.put('contents', content);
}

export async function deleteBook(bookId: string): Promise<void> {
  deleteProgressSnapshotSync(bookId);
  const db = await getDB();
  const tx = db.transaction(
    ['books', 'contents', 'bookmarks', 'highlights'],
    'readwrite'
  );
  await tx.objectStore('books').delete(bookId);
  await tx.objectStore('contents').delete(bookId);

  const bmKeys = await tx
    .objectStore('bookmarks')
    .index('by-book')
    .getAllKeys(bookId);
  for (const key of bmKeys) {
    await tx.objectStore('bookmarks').delete(key);
  }

  const hlKeys = await tx
    .objectStore('highlights')
    .index('by-book')
    .getAllKeys(bookId);
  for (const key of hlKeys) {
    await tx.objectStore('highlights').delete(key);
  }

  await tx.done;
}

/* ---------------- Bookmarks ---------------- */

export async function getBookmarksByBook(bookId: string): Promise<Bookmark[]> {
  const db = await getDB();
  const items = await db.getAllFromIndex('bookmarks', 'by-book', bookId);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveBookmark(bookmark: Bookmark): Promise<void> {
  const db = await getDB();
  await db.put('bookmarks', bookmark);
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('bookmarks', id);
}

/* ---------------- Highlights & Notes ---------------- */

export async function getHighlightsByBook(bookId: string): Promise<Highlight[]> {
  const db = await getDB();
  const items = await db.getAllFromIndex('highlights', 'by-book', bookId);
  return items.sort((a, b) => {
    if (a.chapterIndex !== b.chapterIndex) return a.chapterIndex - b.chapterIndex;
    if (a.paragraphIndex !== b.paragraphIndex)
      return a.paragraphIndex - b.paragraphIndex;
    return a.createdAt - b.createdAt;
  });
}

export async function getAllHighlights(): Promise<Highlight[]> {
  const db = await getDB();
  return db.getAll('highlights');
}

export async function saveHighlight(highlight: Highlight): Promise<void> {
  const db = await getDB();
  await db.put('highlights', highlight);
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('highlights', id);
}

/* ---------------- Reading Stats ---------------- */

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function recordReadingActivity(
  bookId: string,
  addedSeconds: number,
  addedChars = 0
): Promise<void> {
  if (addedSeconds <= 0 && addedChars <= 0) return;
  const db = await getDB();
  const key = getTodayKey();
  const existing = (await db.get('stats', key)) ?? {
    date: key,
    seconds: 0,
    charsRead: 0,
    bookIds: [],
  };
  existing.seconds += addedSeconds;
  existing.charsRead += addedChars;
  if (!existing.bookIds.includes(bookId)) {
    existing.bookIds.push(bookId);
  }
  await db.put('stats', existing);
}

export async function getAllStats(): Promise<DailyReadingStat[]> {
  const db = await getDB();
  const all = await db.getAll('stats');
  return all.sort((a, b) => a.date.localeCompare(b.date));
}

/* ---------------- Replacement Rules ---------------- */

export async function getAllReplacementRules(): Promise<ReplacementRule[]> {
  const db = await getDB();
  return db.getAll('rules');
}

export async function saveReplacementRule(rule: ReplacementRule): Promise<void> {
  const db = await getDB();
  await db.put('rules', rule);
}

export async function deleteReplacementRule(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('rules', id);
}

/* ---------------- Backup & Restore ---------------- */

export interface BackupPayload {
  version: number;
  exportedAt: number;
  settings: ReadingSettings;
  categories: string[];
  bookmarks: Bookmark[];
  highlights: Highlight[];
  stats: DailyReadingStat[];
  rules: ReplacementRule[];
  bookProgress: {
    id: string;
    title: string;
    currentChapterIndex: number;
    chapterProgress: number;
    overallProgress: number;
    category: string;
    pinned: boolean;
    finished: boolean;
    readSeconds: number;
  }[];
}

export async function exportMetadataBackup(): Promise<BackupPayload> {
  const db = await getDB();
  const [books, bookmarks, highlights, stats, rules] = await Promise.all([
    db.getAll('books'),
    db.getAll('bookmarks'),
    db.getAll('highlights'),
    db.getAll('stats'),
    db.getAll('rules'),
  ]);
  return {
    version: 1,
    exportedAt: Date.now(),
    settings: loadSettings(),
    categories: loadCategories(),
    bookmarks,
    highlights,
    stats,
    rules,
    bookProgress: books.map((b) => ({
      id: b.id,
      title: b.title,
      currentChapterIndex: b.currentChapterIndex,
      chapterProgress: b.chapterProgress,
      overallProgress: b.overallProgress,
      category: b.category,
      pinned: b.pinned,
      finished: b.finished,
      readSeconds: b.readSeconds,
    })),
  };
}

export async function importMetadataBackup(
  payload: BackupPayload
): Promise<{ restoredItems: number }> {
  const db = await getDB();
  let count = 0;

  if (payload.settings) {
    saveSettings({ ...DEFAULT_SETTINGS, ...payload.settings });
  }
  if (Array.isArray(payload.categories) && payload.categories.length > 0) {
    saveCategories(payload.categories);
  }

  const tx = db.transaction(
    ['books', 'bookmarks', 'highlights', 'stats', 'rules'],
    'readwrite'
  );

  if (Array.isArray(payload.bookmarks)) {
    for (const bm of payload.bookmarks) {
      await tx.objectStore('bookmarks').put(bm);
      count++;
    }
  }
  if (Array.isArray(payload.highlights)) {
    for (const hl of payload.highlights) {
      await tx.objectStore('highlights').put(hl);
      count++;
    }
  }
  if (Array.isArray(payload.stats)) {
    for (const st of payload.stats) {
      await tx.objectStore('stats', ).put(st);
      count++;
    }
  }
  if (Array.isArray(payload.rules)) {
    for (const r of payload.rules) {
      await tx.objectStore('rules').put(r);
      count++;
    }
  }
  if (Array.isArray(payload.bookProgress)) {
    const existingBooks = await tx.objectStore('books').getAll();
    for (const bp of payload.bookProgress) {
      const target =
        existingBooks.find((b) => b.id === bp.id) ||
        existingBooks.find((b) => b.title === bp.title);
      if (target) {
        await tx.objectStore('books').put({
          ...target,
          currentChapterIndex: Math.min(
            bp.currentChapterIndex,
            Math.max(0, target.totalChapters - 1)
          ),
          chapterProgress: bp.chapterProgress,
          overallProgress: bp.overallProgress,
          category: bp.category,
          pinned: bp.pinned,
          finished: bp.finished,
          readSeconds: Math.max(target.readSeconds, bp.readSeconds || 0),
        });
        count++;
      }
    }
  }

  await tx.done;
  return { restoredItems: count };
}
