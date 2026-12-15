import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  BrainCircuit,
  CornerDownLeft,
  Film,
  Gamepad2,
  LogIn,
  LogOut,
  Mic,
  Radio,
  Search,
  Server,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';

export interface CommandPaletteItem {
  id: string;
  group: 'Workspaces' | 'Studios & Bridges' | 'System Tools & Actions';
  label: string;
  description: string;
  shortcut?: string;
  keywords: string;
  icon: React.FC<{ className?: string }>;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CommandPaletteItem[];
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  items
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
        return;
      }
      if (e.key === 'Enter' && filtered[selectedIndex]) {
        e.preventDefault();
        audioEngine.playClick();
        filtered[selectedIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, filtered, selectedIndex, onClose]);

  if (!isOpen) return null;

  const groups: Array<CommandPaletteItem['group']> = [
    'Workspaces',
    'Studios & Bridges',
    'System Tools & Actions'
  ];

  let flatCursor = -1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Camelot Command Palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-[#010508]/80 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[#041016] border border-cyan-400/35 shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Search Header */}
        <div className="px-4 py-3.5 border-b border-cyan-500/20 flex items-center gap-3">
          <Search className="w-4 h-4 text-cyan-300 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a realm, Open-Notebook, Hermes VPS, Godot Bridge, or tool..."
            className="flex-1 bg-transparent text-sm text-cyan-50 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Palette"
            className="p-1.5 text-slate-400 hover:text-cyan-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grouped Command List */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-cyan-500/10">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No matching workspaces or commands for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            groups.map((group) => {
              const groupItems = filtered.filter((i) => i.group === group);
              if (groupItems.length === 0) return null;
              return (
                <div key={group} className="py-2">
                  <div className="px-4 py-1.5 text-[11px] font-mono text-slate-400">{group}</div>
                  {groupItems.map((item) => {
                    flatCursor += 1;
                    const idx = flatCursor;
                    const Icon = item.icon;
                    const isSelected = idx === selectedIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => {
                          audioEngine.playClick();
                          item.onSelect();
                          onClose();
                        }}
                        className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isSelected ? 'bg-cyan-400/15 text-white' : 'text-slate-200 hover:bg-cyan-400/10'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isSelected ? 'text-amber-300' : 'text-cyan-300/80'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{item.label}</div>
                            <div className="text-xs text-slate-400 truncate">{item.description}</div>
                          </div>
                        </div>
                        {item.shortcut && (
                          <kbd className="px-2 py-0.5 border border-cyan-500/30 bg-[#01070a] text-[11px] font-mono text-cyan-200 shrink-0">
                            {item.shortcut}
                          </kbd>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {/* Quiet Keyboard Hint Footer */}
        <div className="px-4 py-2.5 border-t border-cyan-500/15 bg-[#020a0e] flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="w-3 h-3 text-cyan-300" />
              <span>Run</span>
            </span>
            <span>↑↓ Navigate</span>
            <span>Esc Close</span>
          </div>
          <span>Keys 1–5 switch realms directly</span>
        </div>
      </div>
    </div>
  );
};

export const PALETTE_ICONS = {
  Activity,
  BookOpen,
  BrainCircuit,
  Film,
  Gamepad2,
  LogIn,
  LogOut,
  Mic,
  Radio,
  Server,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX
};
