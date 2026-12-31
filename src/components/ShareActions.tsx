import { Check, Copy, MessageCircle, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { copyToClipboard } from '../lib/format';

interface ShareActionsProps {
  text: string;
  compact?: boolean;
}

export function ShareActions({ text, compact = false }: ShareActionsProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const encoded = encodeURIComponent(text);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyToClipboard(text);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={handleCopy}
        aria-live="polite"
        className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
      >
        {copied ? (
          <Check className="h-3 w-3 text-[#15803d]" aria-hidden="true" />
        ) : (
          <Copy className="h-3 w-3" aria-hidden="true" />
        )}
        <span>{copied ? 'Copié' : 'Copier'}</span>
      </button>

      <a
        href={`https://wa.me/?text=${encoded}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[#16a34a] hover:text-[#15803d]"
      >
        <MessageCircle className="h-3 w-3" aria-hidden="true" />
        <span>WhatsApp</span>
      </a>

      {!compact && (
        <>
          <a
            href={`https://twitter.com/intent/tweet?text=${encoded}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Share2 className="h-3 w-3" aria-hidden="true" />
            <span>X</span>
          </a>
          <a
            href={`https://www.linkedin.com/feed/?shareActive=true&mini=true&text=${encoded}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[#1d4ed8] hover:text-[#1d4ed8]"
          >
            <Share2 className="h-3 w-3" aria-hidden="true" />
            <span>LinkedIn</span>
          </a>
        </>
      )}
    </div>
  );
}
