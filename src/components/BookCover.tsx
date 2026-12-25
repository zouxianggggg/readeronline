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
  showBadge = true,
}) => {
  const palette =
    COVER_PALETTES[book.coverStyle.paletteIndex % COVER_PALETTES.length];
  const pattern = book.coverStyle.pattern;

  const titleSizeClass =
    size === 'sm'
      ? 'text-xs leading-snug'
      : size === 'lg'
        ? 'text-lg leading-snug'
        : 'text-sm sm:text-[15px] leading-snug';

  const authorSizeClass =
    size === 'sm' ? 'text-[10px]' : size === 'lg' ? 'text-xs' : 'text-[11px]';

  return (
    <div
      className={`book-cover-card relative aspect-[3/4.15] w-full overflow-hidden select-none ${className}`}
      style={{
        background: book.coverUrl
          ? palette.to
          : `linear-gradient(155deg, ${palette.from} 0%, ${palette.to} 100%)`,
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
          className="relative flex h-full w-full flex-col justify-between p-3.5 sm:p-4"
          style={{ color: palette.text }}
        >
          {/* Decorative pattern */}
          {pattern === 'frame' && (
            <div
              className="pointer-events-none absolute inset-2.5 rounded-[3px] border opacity-35"
              style={{ borderColor: palette.accent }}
            />
          )}
          {pattern === 'band' && (
            <div
              className="pointer-events-none absolute inset-x-0 top-[28%] h-[2px] opacity-35"
              style={{ background: palette.accent }}
            />
          )}
          {pattern === 'arch' && (
            <div
              className="pointer-events-none absolute -right-8 -bottom-8 h-28 w-28 rounded-full border-2 opacity-20"
              style={{ borderColor: palette.accent }}
            />
          )}
          {pattern === 'minimal' && (
            <div
              className="pointer-events-none absolute top-4 right-3.5 h-8 w-[2px] opacity-40"
              style={{ background: palette.accent }}
            />
          )}

          {/* Top tiny label */}
          <div className="relative z-10 flex items-center justify-between gap-1">
            <span
              className="inline-block rounded-sm px-1.5 py-0.5 text-[9px] font-medium tracking-wider uppercase"
              style={{
                background: 'rgba(255,255,255,0.1)',
                color: palette.accent,
              }}
            >
              {book.format}
            </span>
            {book.finished && (
              <span
                className="rounded-sm px-1.5 py-0.5 text-[9px] font-medium"
                style={{
                  background: palette.accent,
                  color: '#1b1610',
                }}
              >
                已读完
              </span>
            )}
          </div>

          {/* Center Title */}
          <div className="relative z-10 my-auto py-2">
            <h3
              className={`line-clamp-3 font-serif font-semibold tracking-wide ${titleSizeClass}`}
              style={{
                fontFamily: '"Songti SC", "Noto Serif SC", Georgia, serif',
              }}
            >
              {book.title}
            </h3>
            <div
              className="mt-2 h-[1.5px] w-6 opacity-60"
              style={{ background: palette.accent }}
            />
          </div>

          {/* Bottom Author */}
          <div className="relative z-10 flex items-end justify-between gap-1">
            <p
              className={`truncate opacity-80 ${authorSizeClass}`}
              style={{ color: palette.accent }}
            >
              {book.author}
            </p>
          </div>
        </div>
      )}

      {/* Book spine sheen */}
      <div className="book-spine-highlight pointer-events-none absolute inset-0" />

      {/* Format badge on real cover image */}
      {book.coverUrl && showBadge && (
        <span className="absolute top-2 right-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium tracking-wider text-white uppercase backdrop-blur-sm">
          {book.format}
        </span>
      )}

      {/* Progress strip at bottom */}
      {book.overallProgress > 0 && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-black/25">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${Math.min(100, Math.max(2, book.overallProgress))}%`,
              background: palette.accent,
            }}
          />
        </div>
      )}
    </div>
  );
};
