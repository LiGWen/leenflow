import { lstat, open } from 'node:fs/promises';
import { sourceLimit, sourceLimitLabel } from '../shared/knowledge';

export class SourceError extends Error {}
export function readableError(e: unknown) {
  if (e instanceof SourceError) return e;
  const code = (e as NodeJS.ErrnoException)?.code;
  if (code === 'ENOENT' || code === 'ENOTDIR') return new SourceError('文件已移动或删除，请刷新目录后重新选择。');
  if (code === 'EPERM' || code === 'EACCES') return new SourceError('没有读取权限，请检查文件权限或占用情况。');
  return new SourceError('文件读取失败，请确认文件仍可访问。');
}
export function checkSize(size: number) {
  if (size > sourceLimit) throw new SourceError(`文件过大（${size.toLocaleString('zh-CN')} 字节）。单个源文件最多 ${sourceLimitLabel}，请拆分后打开。`);
}
export const bom = Buffer.from([239,187,191]);
export async function readSourceBytes(path: string) {
  try {
    const before = await lstat(path);
    if (!before.isFile() || before.nlink !== 1) throw new SourceError('仅能读取普通文件，不支持链接。');
    checkSize(before.size);
    const handle = await open(path, 'r');
    try {
      const info = await handle.stat();
      const changed = () => new SourceError('文件在读取期间发生变化，请重新打开。');
      if (!info.isFile() || info.nlink !== 1 || info.dev !== before.dev || info.ino !== before.ino) throw changed();
      checkSize(info.size);
      const bytes = Buffer.alloc(info.size);
      for (let at = 0; at < bytes.length;) {
        const part = await handle.read(bytes, at, bytes.length-at, at);
        if (!part.bytesRead) throw changed();
        at += part.bytesRead;
      }
      const after = await handle.stat();
      if (info.size !== after.size || info.mtimeMs !== after.mtimeMs) throw changed();
      const utf16 = bytes.length >= 2 && [0xfffe,0xfeff].includes(bytes.readUInt16LE(0));
      if (utf16) throw new SourceError('该文件使用 UTF-16，请转为 UTF-8 后打开。');
      if (bytes.includes(0)) throw new SourceError('文件含空字节，可能是二进制文件或非 UTF-8 文本。');
      let text: string;
      try { text = new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
      catch { throw new SourceError('文件不是有效的 UTF-8 文本，请确认原编码并转换为 UTF-8 后打开。'); }
      return {bytes, text, mode: info.mode & 0o777, hasBom: bytes.subarray(0,3).equals(bom), stamp: `${info.size}:${info.mtimeMs}:${info.ctimeMs}:${info.ino}`};
    } finally { await handle.close(); }
  } catch (error) { throw readableError(error); }
}
