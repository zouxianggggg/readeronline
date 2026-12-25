import React from 'react';
import {
  BookOpen,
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
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/35 sm:items-center sm:justify-end sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-fade-up max-h-[82vh] w-full overflow-y-auto rounded-t-3xl border p-5 shadow-2xl sm:max-h-[88vh] sm:w-[390px] sm:rounded-2xl"
        style={{
          background: theme.surface,
          borderColor: theme.border,
          color: theme.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold">排版与阅读设置</h3>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onChange({ ...DEFAULT_SETTINGS })}
              title="恢复默认排版"
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] hover:opacity-80"
              style={{ color: theme.textMuted }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重置
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1 hover:opacity-75"
              style={{ color: theme.textMuted }}
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        <div className="space-y-5 text-xs">
          {/* Theme swatches */}
          <div>
            <p className="mb-2 font-medium" style={{ color: theme.textMuted }}>
              护眼背景主题
            </p>
            <div className="grid grid-cols-7 gap-2">
              {THEME_LIST.map((t) => {
                const active = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onChange({ theme: t.id })}
                    className="flex flex-col items-center gap-1"
                    title={t.name}
                  >
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-full border-2 text-[10px] font-semibold transition"
                      style={{
                        background: t.bg,
                        color: t.text,
                        borderColor: active ? theme.accent : t.border,
                        transform: active ? 'scale(1.08)' : 'scale(1)',
                      }}
                    >
                      文
                    </span>
                    <span
                      className="text-[10px]"
                      style={{
                        color: active ? theme.accent : theme.textMuted,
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

          {/* Reading Mode & Column Mode */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="mb-2 font-medium" style={{ color: theme.textMuted }}>
                翻页模式
              </p>
              <div
                className="grid grid-cols-2 gap-1 rounded-xl p-1"
                style={{ background: theme.surfaceMuted }}
              >
                <button
                  onClick={() => onChange({ readingMode: 'scroll' })}
                  className="flex items-center justify-center gap-1 rounded-lg py-1.5 font-medium transition"
                  style={{
                    background:
                      settings.readingMode === 'scroll'
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.readingMode === 'scroll'
                        ? theme.accent
                        : theme.textMuted,
                  }}
                >
                  <ScrollText className="h-3.5 w-3.5" />
                  上下滚屏
                </button>
                <button
                  onClick={() => onChange({ readingMode: 'paginated' })}
                  className="flex items-center justify-center gap-1 rounded-lg py-1.5 font-medium transition"
                  style={{
                    background:
                      settings.readingMode === 'paginated'
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.readingMode === 'paginated'
                        ? theme.accent
                        : theme.textMuted,
                  }}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  左右分页
                </button>
              </div>
            </div>

            <div>
              <p className="mb-2 font-medium" style={{ color: theme.textMuted }}>
                宽屏版式
              </p>
              <div
                className="grid grid-cols-2 gap-1 rounded-xl p-1"
                style={{ background: theme.surfaceMuted }}
              >
                <button
                  onClick={() => onChange({ columnMode: 'single' })}
                  className="flex items-center justify-center gap-1 rounded-lg py-1.5 font-medium transition"
                  style={{
                    background:
                      settings.columnMode === 'single'
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.columnMode === 'single'
                        ? theme.accent
                        : theme.textMuted,
                  }}
                >
                  <Square className="h-3.5 w-3.5" />
                  单栏
                </button>
                <button
                  onClick={() => onChange({ columnMode: 'double' })}
                  className="flex items-center justify-center gap-1 rounded-lg py-1.5 font-medium transition"
                  style={{
                    background:
                      settings.columnMode === 'double'
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.columnMode === 'double'
                        ? theme.accent
                        : theme.textMuted,
                  }}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  双栏对开
                </button>
              </div>
            </div>
          </div>

          {/* Font family */}
          <div>
            <p className="mb-2 font-medium" style={{ color: theme.textMuted }}>
              正文字体
            </p>
            <div className="grid grid-cols-4 gap-2">
              {FONT_OPTIONS.map((f) => {
                const active = settings.fontFamily === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => onChange({ fontFamily: f.id })}
                    className="flex flex-col items-center rounded-xl border py-2 transition"
                    style={{
                      borderColor: active ? theme.accent : theme.border,
                      background: active ? theme.accentSoft : theme.surfaceMuted,
                      color: active ? theme.accent : theme.text,
                    }}
                  >
                    <span className="text-base" style={{ fontFamily: f.stack }}>
                      {f.preview}
                    </span>
                    <span className="mt-0.5 text-[10px]">{f.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font size */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-medium" style={{ color: theme.textMuted }}>
                字号大小
              </span>
              <span className="font-semibold">{settings.fontSize} px</span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() =>
                  onChange({ fontSize: Math.max(13, settings.fontSize - 1) })
                }
                className="flex h-8 w-10 items-center justify-center rounded-lg border hover:opacity-80"
                style={{ borderColor: theme.border, background: theme.surfaceMuted }}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={13}
                max={34}
                step={1}
                value={settings.fontSize}
                onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
                className="flex-1 accent-amber-700"
              />
              <button
                onClick={() =>
                  onChange({ fontSize: Math.min(34, settings.fontSize + 1) })
                }
                className="flex h-8 w-10 items-center justify-center rounded-lg border hover:opacity-80"
                style={{ borderColor: theme.border, background: theme.surfaceMuted }}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Line height & Paragraph spacing & Max width */}
          <div className="grid grid-cols-1 gap-3.5">
            <div>
              <div className="mb-1 flex justify-between">
                <span style={{ color: theme.textMuted }}>行距</span>
                <span>{settings.lineHeight.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={1.4}
                max={2.6}
                step={0.05}
                value={settings.lineHeight}
                onChange={(e) => onChange({ lineHeight: Number(e.target.value) })}
                className="w-full accent-amber-700"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span style={{ color: theme.textMuted }}>段间距</span>
                <span>{settings.paragraphSpacing} px</span>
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
                className="w-full accent-amber-700"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span style={{ color: theme.textMuted }}>页面阅读宽度</span>
                <span>{settings.maxWidth} px</span>
              </div>
              <input
                type="range"
                min={540}
                max={1140}
                step={20}
                value={settings.maxWidth}
                onChange={(e) => onChange({ maxWidth: Number(e.target.value) })}
                className="w-full accent-amber-700"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span
                  className="flex items-center gap-1"
                  style={{ color: theme.textMuted }}
                >
                  <Sun className="h-3.5 w-3.5" />
                  屏幕护眼亮度
                </span>
                <span>{settings.brightness}%</span>
              </div>
              <input
                type="range"
                min={45}
                max={100}
                step={5}
                value={settings.brightness}
                onChange={(e) => onChange({ brightness: Number(e.target.value) })}
                className="w-full accent-amber-700"
              />
            </div>
          </div>

          {/* Simplified / Traditional Conversion */}
          <div>
            <p
              className="mb-2 flex items-center gap-1.5 font-medium"
              style={{ color: theme.textMuted }}
            >
              <Languages className="h-3.5 w-3.5" />
              简繁实时转换
            </p>
            <div
              className="grid grid-cols-3 gap-1 rounded-xl p-1"
              style={{ background: theme.surfaceMuted }}
            >
              {(
                [
                  ['none', '保持原文'],
                  ['t2s', '转为简体'],
                  ['s2t', '转为繁体'],
                ] as [ConversionMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => onChange({ conversion: mode })}
                  className="rounded-lg py-1.5 font-medium transition"
                  style={{
                    background:
                      settings.conversion === mode
                        ? theme.surface
                        : 'transparent',
                    color:
                      settings.conversion === mode
                        ? theme.accent
                        : theme.textMuted,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            {[
              {
                label: '段首缩进两格',
                checked: settings.indentParagraph,
                toggle: () =>
                  onChange({ indentParagraph: !settings.indentParagraph }),
              },
              {
                label: '字体加粗显示',
                checked: settings.fontWeight === 500,
                toggle: () =>
                  onChange({
                    fontWeight: settings.fontWeight === 500 ? 400 : 500,
                  }),
              },
              {
                label: '底部状态栏',
                checked: settings.showStatusBar,
                toggle: () =>
                  onChange({ showStatusBar: !settings.showStatusBar }),
              },
              {
                label: '翻页过渡动画',
                checked: settings.pageAnimation,
                toggle: () =>
                  onChange({ pageAnimation: !settings.pageAnimation }),
              },
            ].map((item) => (
              <button
                key={item.label}
                onClick={item.toggle}
                className="flex items-center justify-between rounded-xl border px-3 py-2 text-[11px] transition"
                style={{
                  borderColor: item.checked ? theme.accent : theme.border,
                  background: item.checked ? theme.accentSoft : theme.surfaceMuted,
                  color: item.checked ? theme.accent : theme.textMuted,
                }}
              >
                <span>{item.label}</span>
                <span className="font-semibold">{item.checked ? '开' : '关'}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
