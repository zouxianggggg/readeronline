import React, { useEffect, useState } from 'react';
import {
  Headphones,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Timer,
  X,
} from 'lucide-react';
import type { ReaderThemeConfig, ReadingSettings } from '../../types';

interface TtsBarProps {
  open: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  currentParagraphIndex: number;
  totalParagraphs: number;
  sleepRemainingSec: number | null;
  stopAfterChapter: boolean;
  settings: ReadingSettings;
  theme: ReaderThemeConfig;
  onPlayPause: () => void;
  onStop: () => void;
  onPrevParagraph: () => void;
  onNextParagraph: () => void;
  onChangeSettings: (patch: Partial<ReadingSettings>) => void;
  onSetSleepTimer: (minutes: number | 'chapter' | null) => void;
  onClose: () => void;
}

export const TtsBar: React.FC<TtsBarProps> = ({
  open,
  isPlaying,
  isPaused,
  currentParagraphIndex,
  totalParagraphs,
  sleepRemainingSec,
  stopAfterChapter,
  settings,
  theme,
  onPlayPause,
  onStop,
  onPrevParagraph,
  onNextParagraph,
  onChangeSettings,
  onSetSleepTimer,
  onClose,
}) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      const sorted = [...list].sort((a, b) => {
        const aZh = a.lang.toLowerCase().startsWith('zh') ? 0 : 1;
        const bZh = b.lang.toLowerCase().startsWith('zh') ? 0 : 1;
        return aZh - bZh || a.name.localeCompare(b.name);
      });
      setVoices(sorted);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  if (!open) return null;

  const supported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="animate-fade-up fixed inset-x-3 bottom-4 z-40 mx-auto max-w-xl rounded-2xl border p-4 shadow-2xl backdrop-blur-md"
      style={{
        background: `${theme.surface}f2`,
        borderColor: theme.border,
        color: theme.text,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Headphones className="h-4 w-4" style={{ color: theme.accent }} />
          <span>语音听书朗读</span>
          <span className="font-normal" style={{ color: theme.textMuted }}>
            第 {currentParagraphIndex + 1} / {Math.max(1, totalParagraphs)} 段
          </span>
          {sleepRemainingSec !== null && (
            <span
              className="rounded-full px-2 py-0.5 text-[10px]"
              style={{ background: theme.accentSoft, color: theme.accent }}
            >
              定时 {formatTimer(sleepRemainingSec)}
            </span>
          )}
          {stopAfterChapter && (
            <span
              className="rounded-full px-2 py-0.5 text-[10px]"
              style={{ background: theme.accentSoft, color: theme.accent }}
            >
              播完本章停止
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1 hover:opacity-75"
          style={{ color: theme.textMuted }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!supported ? (
        <p className="mt-3 text-xs" style={{ color: theme.textMuted }}>
          当前浏览器不支持 Web Speech 语音朗读功能，请使用 Chrome / Edge / Safari。
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {/* Controls */}
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={onPrevParagraph}
              title="上一段"
              className="rounded-xl border p-2 hover:opacity-80"
              style={{ borderColor: theme.border, background: theme.surfaceMuted }}
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              onClick={onPlayPause}
              className="flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md transition hover:scale-105"
              style={{ background: theme.accent }}
            >
              {isPlaying && !isPaused ? (
                <Pause className="h-5 w-5" />
              ) : (
                <Play className="ml-0.5 h-5 w-5" />
              )}
            </button>
            <button
              onClick={onNextParagraph}
              title="下一段"
              className="rounded-xl border p-2 hover:opacity-80"
              style={{ borderColor: theme.border, background: theme.surfaceMuted }}
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              onClick={onStop}
              title="停止朗读"
              className="rounded-xl border p-2 hover:opacity-80"
              style={{ borderColor: theme.border, background: theme.surfaceMuted }}
            >
              <Square className="h-4 w-4" />
            </button>
          </div>

          {/* Speed + Voice + Sleep timer */}
          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
            <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5" style={{ background: theme.surfaceMuted }}>
              <span style={{ color: theme.textMuted }}>语速</span>
              <select
                value={settings.ttsRate}
                onChange={(e) =>
                  onChangeSettings({ ttsRate: Number(e.target.value) })
                }
                className="bg-transparent font-medium outline-none"
                style={{ color: theme.text }}
              >
                {[0.75, 0.9, 1.0, 1.15, 1.25, 1.5, 1.75, 2.0].map((r) => (
                  <option key={r} value={r} style={{ color: '#111' }}>
                    {r}x
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5" style={{ background: theme.surfaceMuted }}>
              <Timer className="h-3.5 w-3.5 shrink-0" style={{ color: theme.textMuted }} />
              <select
                value={
                  stopAfterChapter
                    ? 'chapter'
                    : sleepRemainingSec !== null
                      ? String(Math.ceil(sleepRemainingSec / 60))
                      : ''
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) onSetSleepTimer(null);
                  else if (val === 'chapter') onSetSleepTimer('chapter');
                  else onSetSleepTimer(Number(val));
                }}
                className="min-w-0 flex-1 bg-transparent font-medium outline-none"
                style={{ color: theme.text }}
              >
                <option value="" style={{ color: '#111' }}>
                  不定时
                </option>
                <option value="15" style={{ color: '#111' }}>
                  15 分钟后停止
                </option>
                <option value="30" style={{ color: '#111' }}>
                  30 分钟后停止
                </option>
                <option value="45" style={{ color: '#111' }}>
                  45 分钟后停止
                </option>
                <option value="60" style={{ color: '#111' }}>
                  60 分钟后停止
                </option>
                <option value="chapter" style={{ color: '#111' }}>
                  播完本章停止
                </option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5" style={{ background: theme.surfaceMuted }}>
              <select
                value={settings.ttsVoiceURI}
                onChange={(e) =>
                  onChangeSettings({ ttsVoiceURI: e.target.value })
                }
                className="w-full truncate bg-transparent text-[11px] outline-none"
                style={{ color: theme.text }}
              >
                <option value="" style={{ color: '#111' }}>
                  系统默认语音
                </option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI} style={{ color: '#111' }}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
