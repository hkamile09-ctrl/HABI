import { ArrowUpRight, Check } from 'lucide-react';
import { SOCIAL_NETWORKS, type NetworkId } from '../data/networks';

interface NetworksDirectoryProps {
  selectedNetworks: NetworkId[];
  onToggleNetwork: (id: NetworkId) => void;
  onCreateOnNetwork: (id: NetworkId) => void;
}

export function NetworksDirectory({
  selectedNetworks,
  onToggleNetwork,
  onCreateOnNetwork,
}: NetworksDirectoryProps) {
  return (
    <section className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance text-[var(--text-primary)]">
          Réseaux & spécifications
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Limites de biographie, formats les plus efficaces et règles SEO propres à chaque
          plateforme pour maximiser votre portée organique.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {SOCIAL_NETWORKS.map((net) => {
          const isSelected = selectedNetworks.includes(net.id);
          return (
            <article
              key={net.id}
              className="card-3d flex flex-col justify-between rounded-2xl p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="swatch-3d h-3 w-3 shrink-0"
                      style={{ backgroundColor: net.accentHex }}
                      aria-hidden="true"
                    />
                    <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      {net.name}
                    </h2>
                  </div>
                  <span className="font-mono-num text-xs text-[var(--text-muted)]">
                    Bio {net.bioLimit}
                  </span>
                </div>

                <p className="mt-2 text-xs font-medium text-[var(--accent)]">
                  {net.bestFormat}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {net.description}
                </p>
                <p className="mt-3 border-t border-[var(--border-subtle)] pt-3 text-xs leading-relaxed text-[var(--text-muted)]">
                  SEO : {net.seoTip}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onCreateOnNetwork(net.id)}
                  className="flex cursor-pointer items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--accent)] transition-opacity hover:opacity-80"
                >
                  <span>Ouvrir le créateur</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onToggleNetwork(net.id)}
                  className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                  <span>{isSelected ? 'Actif' : 'Activer'}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
