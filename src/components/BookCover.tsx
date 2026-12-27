import React from 'react';
import type { Book } from '../types';
import { COVER_PALETTES } from '../constants/themes';

interface BookCoverProps {
  book: Book;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showBadge?: boolean;
}

export const BookCover: React.FC<BookCoverProps> = ({
  book,
  size = 'md',
  className = '',
  showBadge = false,
}) => {
  const palette =
    COVER_PALETTES[book.coverStyle.paletteIndex % COVER_PALETTES.length];
  const pattern = book.coverStyle.pattern;

  const titleSizeClass =
    size === 'sm'
      ? 'text-[12px] leading-[1.4]'
      : size === 'lg'
        ? 'text-[20px] leading-[1.35]'
        : 'text-[15px] leading-[1.38]';

  const authorSizeClass =
    size === 'sm' ? 'text-[10px]' : size === 'lg' ? 'text-xs' : 'text-[11px]';

  const padClass =
    size === 'sm' ? 'p-3' : size === 'lg' ? 'p-6' : 'p-4 sm:p-5';

  return (
    <div
      className={`book-cover-card relative aspect-[2/3] w-full overflow-hidden select-none ${className}`}
      style={{
        background: book.coverUrl
          ? palette.to
          : `linear-gradient(160deg, ${palette.from} 0%, ${palette.to} 100%)`,
      }}
    >
      {book.coverUrl ? (
        <img
          src={book.coverUrl}
          alt={book.title}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <div
          className={`paper-grain relative flex h-full w-full flex-col justify-between ${padClass}`}
          style={{ color: palette.text }}
        >
          {/* Subtle editorial clothbound geometry */}
          {pattern === 'frame' && (
            <div
              className="pointer-events-none absolute inset-3 rounded-[2px] border opacity-25"
              style={{ borderColor: palette.accent }}
            />
          )}
          {pattern === 'band' && (
            <div
              className="pointer-events-none absolute inset-x-4 top-[22%] h-[1px] opacity-30"
              style={{ background: palette.accent }}
            />
          )}
          {pattern === 'arch' && (
            <div
              className="pointer-events-none absolute -right-10 -bottom-10 h-32 w-32 rounded-full border opacity-18"
              style={{ borderColor: palette.accent }}
            />
          )}
          {pattern === 'minimal' && (
            <div
              className="pointer-events-none absolute top-4 left-4 h-[1px] w-7 opacity-45"
              style={{ background: palette.accent }}
            />
          )}

          {/* Top subtle colophon */}
          <div className="relative z-10 flex items-center justify-between">
            <span
              className="text-[9px] font-medium tracking-[0.18em] uppercase opacity-65"
              style={{ color: palette.accent }}
            >
              {book.format}
            </span>
            {book.finished && (
              <span
                className="rounded-full px-1.5 py-0.5 text-[9px] font-medium"
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  color: palette.text,
                }}
              >
                已读完
              </span>
            )}
          </div>

          {/* Editorial serif title block */}
          <div className="relative z-10 my-auto py-2">
            <h3
              className={`line-clamp-3 font-medium tracking-wide ${titleSizeClass}`}
              style={{
                fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
              }}
            >
              {book.title}
            </h3>
            <div
              className="mt-3 h-[1px] w-5 opacity-45"
              style={{ background: palette.accent }}
            />
          </div>

          {/* Bottom author */}
          <div className="relative z-10">
            <p
              className={`truncate tracking-wider opacity-75 ${authorSizeClass}`}
              style={{ color: palette.accent }}
            >
              {book.author}
            </p>
          </div>
        </div>
      )}

      {/* Hardcover spine groove & right paper edge sheen */}
      <div className="book-spine-highlight pointer-events-none absolute inset-0" />

      {book.coverUrl && showBadge && (
        <span className="apple-glass absolute top-2 right-2 rounded-full bg-black/45 px-2 py-0.5 text-[9px] font-medium tracking-wider text-white uppercase">
          {book.format}
        </span>
      )}

      {/* Whisper-thin reading progress indicator */}
      {book.overallProgress > 0 && (
        <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-black/20">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${Math.min(100, Math.max(3, book.overallProgress))}%`,
              background: palette.accent,
            }}
          />
        </div>
      )}
    </div>
  );
};
