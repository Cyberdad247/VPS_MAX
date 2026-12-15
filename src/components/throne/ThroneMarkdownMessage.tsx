import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface ThroneMarkdownMessageProps {
  content: string;
}

function renderInlineSegments(text: string): React.ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 bg-[#02121a] border border-cyan-500/25 font-mono text-[12px] text-cyan-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-[#f3dfb5]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

const CodeFenceBlock: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code).then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      });
    }
  };

  return (
    <div className="my-2.5 border border-cyan-500/25 bg-[#01080c] overflow-hidden">
      <div className="px-3 py-1.5 border-b border-cyan-500/15 bg-[#03121a] flex items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
        <span>{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-cyan-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs font-mono text-cyan-100 leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const ThroneMarkdownMessage: React.FC<ThroneMarkdownMessageProps> = ({ content }) => {
  const segments = content.split(/(```[\w-]*\n[\s\S]*?```)/g);

  return (
    <div className="space-y-2 text-[14.5px] leading-[1.62] text-slate-100">
      {segments.map((seg, sIdx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const match = seg.match(/^```([\w-]*)\n([\s\S]*?)```$/);
          if (match) {
            return <CodeFenceBlock key={sIdx} language={match[1]} code={match[2].trimEnd()} />;
          }
        }

        const lines = seg.split('\n');
        return (
          <div key={sIdx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;

              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={lIdx} className="font-heraldic text-sm font-semibold text-[#f2bd62] pt-1">
                    {renderInlineSegments(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
                const body = trimmed.replace(/^#{1,3}\s+/, '');
                return (
                  <h3 key={lIdx} className="font-heraldic text-base font-semibold text-[#f3dfb5] pt-1.5">
                    {renderInlineSegments(body)}
                  </h3>
                );
              }
              if (/^[-*]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span aria-hidden="true" className="text-cyan-400 mt-[2px]">
                      ·
                    </span>
                    <span className="flex-1">{renderInlineSegments(trimmed.replace(/^[-*]\s+/, ''))}</span>
                  </div>
                );
              }
              if (/^\d+\.\s+/.test(trimmed)) {
                const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
                if (numMatch) {
                  return (
                    <div key={lIdx} className="flex items-start gap-2 pl-1">
                      <span className="font-mono text-xs text-amber-300 tabular-nums mt-[3px]">
                        {numMatch[1]}
                      </span>
                      <span className="flex-1">{renderInlineSegments(numMatch[2])}</span>
                    </div>
                  );
                }
              }

              return <p key={lIdx}>{renderInlineSegments(trimmed)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
};
