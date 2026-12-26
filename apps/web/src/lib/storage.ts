/** localStorage can be missing, full or blocked. The game carries on without it. */
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`tarneeba.${key}`);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(`tarneeba.${key}`);
    else localStorage.setItem(`tarneeba.${key}`, JSON.stringify(value));
  } catch {
    /* keep playing */
  }
}
