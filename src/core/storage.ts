export function createStorage(PREFIX: string) {
  const store = {
    get<T>(k: string): T | null {
      try {
        const r = localStorage.getItem(PREFIX + k);
        return r ? (JSON.parse(r) as T) : null;
      } catch {
        return null;
      }
    },
    set(k: string, v: unknown) {
      try {
        localStorage.setItem(PREFIX + k, JSON.stringify(v));
      } catch {
        /* storage blocked */
      }
    },
    del(k: string) {
      try {
        localStorage.removeItem(PREFIX + k);
      } catch {
        /* ignore */
      }
    },
  };
  const session = {
    get(k: string) {
      try {
        return sessionStorage.getItem(PREFIX + k);
      } catch {
        return null;
      }
    },
    set(k: string, v: string) {
      try {
        sessionStorage.setItem(PREFIX + k, v);
      } catch {
        /* ignore */
      }
    },
  };
  return { store, session };
}
