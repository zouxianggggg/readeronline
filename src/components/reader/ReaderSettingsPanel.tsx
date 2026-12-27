import React from 'react';
import {
  BookOpen,
  Check,
  Columns2,
  Languages,
  Minus,
  Plus,
  RotateCcw,
  ScrollText,
  Square,
  Sun,
  X,
} from 'lucide-react';
import type {
  ConversionMode,
  ReaderThemeConfig,
  ReadingSettings,
} from '../../types';
import {
  DEFAULT_SETTINGS,
  FONT_OPTIONS,
  THEME_LIST,
} from '../../constants/themes';

interface ReaderSettingsPanelProps {
  open: boolean;
  onClose: () => void;
  settings: ReadingSettings;
  theme: ReaderThemeConfig;
  onChange: (patch: Partial<ReadingSettings>) => void;
}

export const ReaderSettingsPanel: React.FC<ReaderSettingsPanelProps> = ({
  open,
  onClose,
  settings,
  theme,
  onChange,
}) => {
  if (!open) return null;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/25 sm:items-center sm:justify-end sm:p-5"
      onClick={onClose}
    >
      <div
        className={`apple-glass animate-fade-up max-h-[82vh] w-full overflow-y-auto rounded-t-[28px] p-6 sm:max-h-[86vh] sm:w-[380px] sm:rounded-[28px] ${
          theme.isDark ? 'editorial-card-dark' : 'editorial-card'
        }`}
        style={{
          background: theme.isDark
            ? 'rgba(22, 22, 25, 0.92)'
            : 'rgba(255, 255, 255, 0.94)',
          border: `0.5px solid ${theme.border}`,
          color: theme.text,
          paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-5 flex items-center justify-between">
          <h3 className="text-sm font-semibold tracking-tight">主题与排版</h3>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onChange({ ...DEFAULT_SETTINGS })}
              title="恢复默认"
              className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] transition hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: theme.textMuted }}
            >
              <RotateCcw className="h-3 w-3" />
              重置
            </button>
            <button
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: theme.textMuted }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-6 text-xs">
          {/* Paper Theme Swatches (Apple Books circular paper discs) */}
          <div>
            <p className="mb-2.5 text-[11px] font-medium" style={{ color: theme.textMuted }}>
              纸张主题
            </p>
            <div className="grid grid-cols-7 gap-2">
              {THEME_LIST.map((t) => {
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onChange({ theme: t.id })}
                    className="flex flex-col items-center gap-1.5"
                    title={t.name}
                  >
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-full transition-transform duration-200"
                      style={{
                        background: t.bg,
                        color: t.text,
                        boxShadow: active
                          ? `0 0 0 2px ${theme.surface}, 0 0 0 3.5px ${theme.text}`
                          : 'inset 0 0 0 1px rgba(128,128,128,0.22)',
                        transform: active ? 'scale(1.06)' : 'scale(1)',
                      }}
                    >
                      {active ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <span className="text-[11px] font-serif">文</span>
                      )}
                    </span>
                    <span
                      className="text-[10px]"
                      style={{
                        color: active ? theme.text : theme.textMuted,
                        fontWeight: active ? 600 : 400,
                      }}
                    >
                      {t.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reading Mode & Column Segmented Controls */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="mb-2 text-[11px] font-medium" style={{ color: theme.textMuted }}>
                翻页方式
              </p>
              <div
                className="grid grid-cols-2 rounded-full p-0.5"
                style={{ background: theme.surfaceMuted }}
              >
                <button
                  onClick={() => onChange({ readingMode: 'paginated' })}
                  className="flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-medium transition"
                  style={{
                    background:
                      settings.readingMode === 'paginated'
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.readingMode === 'paginated'
                        ? theme.text
                        : theme.textMuted,
                    boxShadow:
                      settings.readingMode === 'paginated'
                        ? '0 1px 4px rgba(0,0,0,0.08)'
                        : 'none',
                  }}
                >
                  <BookOpen className="h-3 w-3" />
                  分页
                </button>
                <button
                  onClick={() => onChange({ readingMode: 'scroll' })}
                  className="flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-medium transition"
                  style={{
                    background:
                      settings.readingMode === 'scroll'
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.readingMode === 'scroll'
                        ? theme.text
                        : theme.textMuted,
                    boxShadow:
                      settings.readingMode === 'scroll'
                        ? '0 1px 4px rgba(0,0,0,0.08)'
                        : 'none',
                  }}
                >
                  <ScrollText className="h-3 w-3" />
                  滚屏
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-medium" style={{ color: theme.textMuted }}>
                宽屏栏数
              </p>
              <div
                className="grid grid-cols-2 rounded-full p-0.5"
                style={{ background: theme.surfaceMuted }}
              >
                <button
                  onClick={() => onChange({ columnMode: 'single' })}
                  className="flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-medium transition"
                  style={{
                    background:
                      settings.columnMode === 'single'
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.columnMode === 'single'
                        ? theme.text
                        : theme.textMuted,
                    boxShadow:
                      settings.columnMode === 'single'
                        ? '0 1px 4px rgba(0,0,0,0.08)'
                        : 'none',
                  }}
                >
                  <Square className="h-3 w-3" />
                  单栏
                </button>
                <button
                  onClick={() => onChange({ columnMode: 'double' })}
                  className="flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-medium transition"
                  style={{
                    background:
                      settings.columnMode === 'double'
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.columnMode === 'double'
                        ? theme.text
                        : theme.textMuted,
                    boxShadow:
                      settings.columnMode === 'double'
                        ? '0 1px 4px rgba(0,0,0,0.08)'
                        : 'none',
                  }}
                >
                  <Columns2 className="h-3 w-3" />
                  双栏
                </button>
              </div>
            </div>
          </div>

          {/* Font Family */}
          <div>
            <p className="mb-2 text-[11px] font-medium" style={{ color: theme.textMuted }}>
              字体
            </p>
            <div className="grid grid-cols-4 gap-2">
              {FONT_OPTIONS.map((f) => {
                const active = settings.fontFamily === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => onChange({ fontFamily: f.id })}
                    className="flex flex-col items-center rounded-2xl py-2.5 transition"
                    style={{
                      background: active
                        ? theme.isDark
                          ? '#F5F5F7'
                          : '#1D1D1F'
                        : theme.surfaceMuted,
                      color: active
                        ? theme.isDark
                          ? '#1D1D1F'
                          : '#FFFFFF'
                        : theme.text,
                    }}
                  >
                    <span className="text-base" style={{ fontFamily: f.stack }}>
                      {f.preview}
                    </span>
                    <span className="mt-0.5 text-[10px] opacity-80">{f.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font size stepper */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() =>
                  onChange({ fontSize: Math.max(13, settings.fontSize - 1) })
                }
                className="flex h-9 w-12 items-center justify-center rounded-full transition hover:opacity-80"
                style={{ background: theme.surfaceMuted }}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <div className="flex-1 text-center">
                <span className="tabular-nums text-xs font-semibold">
                  {settings.fontSize} px
                </span>
              </div>
              <button
                onClick={() =>
                  onChange({ fontSize: Math.min(34, settings.fontSize + 1) })
                }
                className="flex h-9 w-12 items-center justify-center rounded-full transition hover:opacity-80"
                style={{ background: theme.surfaceMuted }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3 rounded-2xl p-4" style={{ background: theme.surfaceMuted }}>
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span style={{ color: theme.textMuted }}>行距</span>
                  <span className="tabular-nums">{settings.lineHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={1.4}
                  max={2.6}
                  step={0.05}
                  value={settings.lineHeight}
                  onChange={(e) => onChange({ lineHeight: Number(e.target.value) })}
                  className="w-full accent-neutral-800 dark:accent-neutral-200"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span style={{ color: theme.textMuted }}>段间距</span>
                  <span className="tabular-nums">{settings.paragraphSpacing} px</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={36}
                  step={2}
                  value={settings.paragraphSpacing}
                  onChange={(e) =>
                    onChange({ paragraphSpacing: Number(e.target.value) })
                  }
                  className="w-full accent-neutral-800 dark:accent-neutral-200"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span style={{ color: theme.textMuted }}>宽屏版心宽度</span>
                  <span className="tabular-nums">{settings.maxWidth} px</span>
                </div>
                <input
                  type="range"
                  min={540}
                  max={1140}
                  step={20}
                  value={settings.maxWidth}
                  onChange={(e) => onChange({ maxWidth: Number(e.target.value) })}
                  className="w-full accent-neutral-800 dark:accent-neutral-200"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span
                    className="flex items-center gap-1"
                    style={{ color: theme.textMuted }}
                  >
                    <Sun className="h-3 w-3" />
                    护眼亮度
                  </span>
                  <span className="tabular-nums">{settings.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={100}
                  step={5}
                  value={settings.brightness}
                  onChange={(e) => onChange({ brightness: Number(e.target.value) })}
                  className="w-full accent-neutral-800 dark:accent-neutral-200"
                />
              </div>
            </div>
          </div>

          {/* Simplified / Traditional */}
          <div>
            <p
              className="mb-2 flex items-center gap-1.5 text-[11px] font-medium"
              style={{ color: theme.textMuted }}
            >
              <Languages className="h-3.5 w-3.5" />
              简繁转换
            </p>
            <div
              className="grid grid-cols-3 rounded-full p-0.5"
              style={{ background: theme.surfaceMuted }}
            >
              {(
                [
                  ['none', '原文'],
                  ['t2s', '简体'],
                  ['s2t', '繁体'],
                ] as [ConversionMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => onChange({ conversion: mode })}
                  className="rounded-full py-1.5 text-[11px] font-medium transition"
                  style={{
                    background:
                      settings.conversion === mode
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.conversion === mode ? theme.text : theme.textMuted,
                    boxShadow:
                      settings.conversion === mode
                        ? '0 1px 4px rgba(0,0,0,0.08)'
                        : 'none',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Clean Toggle Pills */}
          <div className="grid grid-cols-2 gap-2">
            {[
              {
                label: '段首缩进',
                checked: settings.indentParagraph,
                toggle: () =>
                  onChange({ indentParagraph: !settings.indentParagraph }),
              },
              {
                label: '中等字重',
                checked: settings.fontWeight === 500,
                toggle: () =>
                  onChange({
                    fontWeight: settings.fontWeight === 500 ? 400 : 500,
                  }),
              },
              {
                label: '底部页码栏',
                checked: settings.showStatusBar,
                toggle: () =>
                  onChange({ showStatusBar: !settings.showStatusBar }),
              },
              {
                label: '翻页动画',
                checked: settings.pageAnimation,
                toggle: () =>
                  onChange({ pageAnimation: !settings.pageAnimation }),
              },
            ].map((item) => (
              <button
                key={item.label}
                onClick={item.toggle}
                className="flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-[11px] font-medium transition"
                style={{
                  background: item.checked
                    ? theme.isDark
                      ? '#F5F5F7'
                      : '#1D1D1F'
                    : theme.surfaceMuted,
                  color: item.checked
                    ? theme.isDark
                      ? '#1D1D1F'
                      : '#FFFFFF'
                    : theme.textMuted,
                }}
              >
                <span>{item.label}</span>
                <span>{item.checked ? '开' : '关'}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
