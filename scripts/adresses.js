// Only pages of this site, never another host: used to come back after signing in.
export function safeNext(raw, fallback = "index.html") {
  return raw && /^[a-z-]+\.html(\?[^#]*)?$/.test(raw) ? raw : fallback;
}
