import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download } from 'lucide-react';
import { business } from '../data/business';

interface QrEntry {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  file: string;
}

/**
 * Built-in Table & Standee QR Studio (generated 100% client-side, zero API cost).
 * Covers the 4 tables (T-01 to T-04) + general Menu Order QR + Review Standee QR.
 */
export function CounterQrStudio() {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://thehungerhub.vercel.app';
  const [dataUrls, setDataUrls] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const entries: QrEntry[] = [
    ...Object.entries(business.demoTables).map(([token, tableLabel]) => ({
      id: tableLabel,
      title: `Table ${tableLabel}`,
      subtitle: 'Auto-locks dine-in to this table',
      url: `${origin}/q/${token}`,
      file: `hunger-hub-${tableLabel.toLowerCase()}.png`,
    })),
    {
      id: 'menu',
      title: 'Counter / Takeaway QR',
      subtitle: 'Customer picks Dine-in or Takeaway',
      url: `${origin}/menu`,
      file: 'hunger-hub-order-menu.png',
    },
    {
      id: 'review',
      title: 'Google Review QR',
      subtitle: 'Direct to Review Studio',
      url: `${origin}/review`,
      file: 'hunger-hub-review.png',
    },
  ];

  useEffect(() => {
    let active = true;
    Promise.all(
      entries.map(async (e) => {
        const url = await QRCode.toDataURL(e.url, {
          width: 480,
          margin: 2,
          color: { dark: '#241B18', light: '#FFFFFF' },
        });
        return [e.id, url] as const;
      })
    )
      .then((pairs) => {
        if (!active) return;
        setDataUrls(Object.fromEntries(pairs));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [origin]); // eslint-disable-line react-hooks/exhaustive-deps

  const copyLink = (id: string, url: string) => {
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    });
  };

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <h2 className="h-display text-xl">4-Table &amp; Standee QR Studio</h2>
        <p className="mt-1 text-xs text-brown">
          Each table QR (<code className="rounded bg-cream px-1 font-bold">/q/tbl-...</code>) automatically tags orders to that exact table so customers never have to select Dine-in or pick a table.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map((entry) => {
          const img = dataUrls[entry.id];
          return (
            <div key={entry.id} className="card flex flex-col items-center p-4 text-center">
              <div className="text-xs font-extrabold uppercase tracking-wider text-red">
                {business.name}
              </div>
              <h3 className="h-display mt-0.5 text-xl">{entry.title}</h3>
              <p className="text-[11px] font-semibold text-brown">{entry.subtitle}</p>

              <div className="my-3 grid h-44 w-44 place-items-center rounded-2xl border border-line bg-white p-2">
                {img ? (
                  <img src={img} alt={`QR code for ${entry.title}`} className="h-full w-full" />
                ) : (
                  <div className="h-36 w-36 animate-pulse rounded-xl bg-cream" />
                )}
              </div>

              <div className="w-full truncate rounded-lg bg-cream px-2 py-1 text-[10px] font-mono text-brown">
                {entry.url}
              </div>

              <div className="mt-3 flex w-full gap-2">
                {img && (
                  <a
                    href={img}
                    download={entry.file}
                    className="btn-red flex-1 !min-h-[38px] !py-1.5 !text-xs"
                  >
                    <Download className="h-3.5 w-3.5" /> PNG
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => copyLink(entry.id, entry.url)}
                  className="btn-ghost flex-1 !min-h-[38px] !py-1.5 !text-xs"
                >
                  {copiedId === entry.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-leaf" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy Link
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
