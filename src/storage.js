// localStorage can be missing or blocked (sandboxed frames), so never let it throw.
const KEY = 'megaminx.';
export function read(name, fallback) {
  try { const raw = localStorage.getItem(KEY + name); return raw === null ? fallback : JSON.parse(raw) ?? fallback; } catch { return fallback; }
}
export function write(name, value) {
  try { if (value === null) localStorage.removeItem(KEY + name); else localStorage.setItem(KEY + name, JSON.stringify(value)); } catch { /* not saved */ }
}
