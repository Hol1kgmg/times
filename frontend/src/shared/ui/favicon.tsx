import fallbackFavicon from "./fallback-favicon.svg";
import styles from "./favicon.module.css";

export { default as fallbackFavicon } from "./fallback-favicon.svg";

// domain= は http で問い合わせ、https でしか favicon を返さないサイトで既定画像になる (issue #141)。sz=32 は高密度画面でぼかさないため
export const faviconUrl = (url: string) =>
  `https://www.google.com/s2/favicons?domain_url=${new URL(url).origin}&sz=32`;

export const Favicon = ({
  url,
  className,
  alt,
}: {
  url: string;
  className?: string;
  alt?: string;
}) => (
  <img
    alt={alt ?? new URL(url).hostname}
    className={className === undefined ? styles.favicon : `${styles.favicon} ${className}`}
    height={16}
    loading="lazy"
    src={faviconUrl(url)}
    width={16}
    onError={(e) => {
      e.currentTarget.src = fallbackFavicon;
    }}
  />
);
