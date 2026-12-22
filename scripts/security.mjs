// Content-Security-Policy for the published pages: the browser refuses any
// script, connection or frame that is not on this list. Add a host here when
// the site starts using a new service.
import { createHash } from "node:crypto";

const POLICY = {
  "default-src": ["'self'"],
  // 'wasm-unsafe-eval' only allows WebAssembly, for the Python and SQL demos.
  "script-src": ["'self'", "'wasm-unsafe-eval'", "https://cdn.jsdelivr.net", "https://www.clarity.ms", "https://scripts.clarity.ms", "https://static.cloudflareinsights.com"],
  "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdn.jsdelivr.net"],
  "font-src": ["'self'", "data:", "https://fonts.gstatic.com", "https://verses.quran.foundation", "https://fonts.quran.ws"],
  "img-src": ["'self'", "data:", "blob:", "https://doaor.com", "https://*.clarity.ms", "https://c.bing.com"],
  "media-src": ["'self'", "blob:", "https://doaor.com"],
  "connect-src": ["'self'", "https://visits.doaor.com", "https://api.github.com", "https://cdn.jsdelivr.net", "https://pypi.org", "https://files.pythonhosted.org", "https://*.clarity.ms", "https://cloudflareinsights.com"],
  "frame-src": ["'self'", "https://doaor.com", "https://quran.com"],
  "worker-src": ["'self'", "blob:"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
};

// Inline scripts are allowed one by one, by the hash of their exact text.
export function contentSecurityPolicy(html, extra = {}) {
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(([, code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`);
  return Object.entries(POLICY).map(([name, values]) => [name, ...values, ...(name === "script-src" ? hashes : []), ...(extra[name] || [])].join(" ")).join("; ");
}
