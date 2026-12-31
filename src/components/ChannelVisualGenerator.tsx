import { Download, Image as ImageIcon, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { slugifyFilename } from '../lib/format';

interface ChannelVisualGeneratorProps {
  brandName: string;
  niche: string;
  paletteHint: string;
  avatarHint: string;
  bannerHint: string;
}

export function ChannelVisualGenerator({
  brandName,
  niche,
  paletteHint,
  avatarHint,
  bannerHint,
}: ChannelVisualGeneratorProps) {
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [loadingKind, setLoadingKind] = useState<'logo' | 'banner' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Clear previously generated previews when switching to another channel kit
  useEffect(() => {
    setLogoUrl(null);
    setBannerUrl(null);
    setErrorMsg('');
  }, [brandName, niche]);

  const fileSlug = slugifyFilename(brandName, 'chaine');

  const handleGenerate = async (kind: 'logo' | 'banner') => {
    setErrorMsg('');
    setLoadingKind(kind);
    try {
      const styleHint = [
        paletteHint ? `Palette: ${paletteHint}.` : '',
        kind === 'logo' ? avatarHint : bannerHint,
      ]
        .filter(Boolean)
        .join(' ');

      const response = await fetch('/api/ai/channel-visual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          brandName,
          niche,
          styleHint,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Impossible de générer ce visuel.');
      }
      if (kind === 'logo') {
        setLogoUrl(data.imageUrl);
      } else {
        setBannerUrl(data.imageUrl);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la génération de l’image IA.'
      );
    } finally {
      setLoadingKind(null);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-input)] p-4">
      <div>
        <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
          Générateur visuel IA (Logo & Bannière)
        </h3>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Créez et téléchargez directement l’avatar carré (1:1) et la bannière (16:9) de la
          chaîne.
        </p>
      </div>

      {errorMsg && (
        <p className="text-xs font-medium text-[var(--danger)]" role="alert">
          {errorMsg}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        {/* Logo / Avatar */}
        <div className="space-y-3 md:col-span-5">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`Logo généré pour ${brandName}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 p-4 text-center text-[var(--text-muted)]">
                <ImageIcon className="h-6 w-6" aria-hidden="true" />
                <span className="text-xs">Logo carré 1:1</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loadingKind !== null}
              onClick={() => handleGenerate('logo')}
              className="btn-3d flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-60"
            >
              {loadingKind === 'logo' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>{logoUrl ? 'Regénérer logo' : 'Générer logo'}</span>
            </button>
            {logoUrl && (
              <a
                href={logoUrl}
                download={`logo-${fileSlug}.png`}
                aria-label="Télécharger le logo"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-white text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {/* Banner 16:9 */}
        <div className="space-y-3 md:col-span-7">
          <div className="flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white">
            {bannerUrl ? (
              <img
                src={bannerUrl}
                alt={`Bannière générée pour ${brandName}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 p-4 text-center text-[var(--text-muted)]">
                <ImageIcon className="h-6 w-6" aria-hidden="true" />
                <span className="text-xs">Bannière 16:9</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loadingKind !== null}
              onClick={() => handleGenerate('banner')}
              className="btn-3d flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-60"
            >
              {loadingKind === 'banner' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>{bannerUrl ? 'Regénérer bannière' : 'Générer bannière'}</span>
            </button>
            {bannerUrl && (
              <a
                href={bannerUrl}
                download={`banniere-${fileSlug}.png`}
                aria-label="Télécharger la bannière"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-white text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
