export const AUTHOR = 'Vijay P'
/** Optional: your GitHub or LinkedIn address. Empty shows the name without a link. */
export const AUTHOR_URL: string = ''

/** The public repository, worked out from the GitHub Pages address. */
export function sourceUrl() {
  const m = location.hostname.match(/^([\w-]+)\.github\.io$/)
  return m ? `https://github.com/${m[1]}/${location.pathname.split('/')[1] || location.hostname}` : 'https://github.com'
}
