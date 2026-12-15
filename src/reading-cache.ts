import type { Index } from "./index.ts";

type Note = { source: string; index: Index };
type FileInfo = { path: string; stat: { mtime: number; size: number } };
type Entry = {
  mtime: number;
  size: number;
  value: Note | Promise<Note | undefined>;
};

// Multiple preview fragments can arrive before the first vault read finishes.
// Share that read and return synchronously once the source has been indexed.
export class ReadingCache {
  private entries = new Map<string, Entry>();
  clear() {
    this.entries.clear();
  }
  invalidate(path: string) {
    this.entries.delete(path);
  }
  get(
    file: FileInfo,
    read: () => string | Promise<string>,
    index: (source: string) => Index,
  ) {
    const {
      path,
      stat: { mtime, size },
    } = file;
    const existing = this.entries.get(path);
    if (existing && existing.mtime === mtime && existing.size === size)
      return existing.value;
    if (!existing && this.entries.size >= 5)
      this.entries.delete(this.entries.keys().next().value!);
    const data = read();
    if (typeof data === "string") {
      const value = { source: data, index: index(data) };
      this.entries.set(path, { mtime, size, value });
      return value;
    }
    const entry: Entry = {
      mtime,
      size,
      value: data
        .then((source) => {
          if (this.entries.get(path) !== entry) return;
          return (entry.value = { source, index: index(source) });
        })
        .catch((error) => {
          if (this.entries.get(path) === entry) this.invalidate(path);
          throw error;
        }),
    };
    this.entries.set(path, entry);
    return entry.value;
  }
}
