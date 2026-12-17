import { useEffect, useState, type ImgHTMLAttributes } from 'react';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { src: string };

/**
 * <img> that loads its bytes with fetch() and shows them through a blob: URL.
 *
 * Why: inside Capacitor the page origin is https://localhost. Chromium auto-upgrades
 * plain <img src="http://..."> to https and blocks it when that fails, while fetch/XHR
 * are allowed by `allowMixedContent`. The same pattern also lets you add an
 * Authorization header for private photos, which a bare <img> can't send.
 * In production (API on https) a plain <img> works too.
 */
export function RemoteImage({ src, alt, ...rest }: Props) {
  const [objectUrl, setObjectUrl] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let url: string | undefined;
    const controller = new AbortController();
    setFailed(false);
    fetch(src, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setObjectUrl(url);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      // Blob URLs hold memory until revoked.
      if (url) URL.revokeObjectURL(url);
    };
  }, [src]);

  if (failed) return <div className="img-placeholder">Image unavailable</div>;
  if (!objectUrl) return <div className="img-placeholder" aria-busy="true" />;
  return <img src={objectUrl} alt={alt} {...rest} />;
}
