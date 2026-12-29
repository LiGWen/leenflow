import { spawn, type ChildProcess } from 'node:child_process';
import { join, delimiter, isAbsolute, normalize, relative, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { stat, realpath, access, constants } from 'node:fs/promises';
import { StringDecoder } from 'node:string_decoder';
import { tools, type Job, type Launch } from '../shared/runtime';
import type { ProjectAccess } from './project-tree';
const win = process.platform === 'win32';
const system = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
export const shellPaths: Record<string, string> = win
  ? { PowerShell: join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), CMD: join(system, 'cmd.exe') }
  : { Bash: '/bin/bash', Zsh: '/bin/zsh', sh: '/bin/sh' };
const trustedPath = [...new Set([...(process.env.PATH ?? '').split(delimiter), ...(win ? [] : ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'])]
  .filter(p => isAbsolute(p) && !p.startsWith('\\\\')).map(p => normalize(p)))].slice(0, 150);
async function executable(file: string) { try { await access(file, constants.X_OK); return (await stat(file)).isFile(); } catch { return false; } }
function inside(root: string, path: string) { const r = relative(root, path); return !r || (!r.startsWith(`..${sep}`) && r !== '..' && !isAbsolute(r)); }
export async function inspectTools(root?: string) {
  const result = tools.map(name => ({ name, folders: [] as string[] }));
  for (const dir of trustedPath.filter(p => !root || !inside(root, p))) {
    await Promise.all(result.map(async r => {
      for (const suffix of win ? ['.exe', '.cmd', '.bat'] : ['']) if (await executable(join(dir, r.name + suffix))) { r.folders.push(dir); break; }
    }));
  }
  return result;
}
export function terminate(p: ChildProcess) {
  if (!p.pid || p.exitCode !== null || p.signalCode !== null) return;
  if (win) {
    const kill = spawn(join(system, 'taskkill.exe'), ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    kill.on('error', () => p.kill()); kill.on('exit', code => { if (code) p.kill(); });
  } else { try { process.kill(-p.pid, 'SIGKILL'); } catch { p.kill(); } }
}
export function cleanEnv(folder?: string, root?: string) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^(?:ELECTRON_|LEENFLOW_|NODE_OPTIONS$|NODE_INSPECT_RESUME_ON_START$)|(?:SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY)/i.test(key)) delete env[key];
  // This is user-authorized execution, not an OS sandbox. Inherited system credentials may still be accessible.
  env.PATH = [...(folder ? [folder] : []), ...trustedPath.filter(p => !root || !inside(root, p))].join(delimiter);
  return env;
}
export type Approval = (title: string, detail: string) => Promise<boolean>;
export class Runtime {
  private rows = new Map<string, { tree: string; job: Job; child?: ChildProcess }>();
  private prompting = false;
  private generations = new Map<string, number>();
  private audit: { tree: string; text: string }[] = [];
  constructor(private project: Pick<ProjectAccess, 'directory'>, private approve: Approval) {}
  private record(tree: string, text: string) { this.audit.push({ tree, text: `${new Date().toISOString()} ${text}` }); this.audit = this.audit.slice(-100); }
  log(tree: string) { this.project.directory(tree); return this.audit.filter(r => r.tree === tree).map(r => r.text); }
  async shells(tree: string) { this.project.directory(tree); return (await Promise.all(Object.entries(shellPaths).map(async ([k, p]) => await executable(p) ? k : ''))).filter(Boolean); }
  async environments(tree: string) { return inspectTools(this.project.directory(tree)); }
  jobs(tree: string) { this.project.directory(tree); return [...this.rows.values()].filter(r => r.tree === tree).map(r => ({ ...r.job })); }
  stop(tree: string, id: string) { this.project.directory(tree); const r = this.rows.get(id); if (r?.tree === tree && r.child) { this.record(tree, `stop ${id}`); r.job.state = 'stopping'; terminate(r.child); } }
  dispose(tree?: string) {
    const trees = tree ? [tree] : [...new Set([...this.rows.values()].map(r => r.tree).concat([...this.generations.keys()]))];
    for (const t of trees) this.generations.set(t, (this.generations.get(t) ?? 0) + 1);
    for (const [id, r] of this.rows) if (!tree || tree === r.tree) { if (r.child) terminate(r.child); this.rows.delete(id); }
    this.audit = this.audit.filter(r => tree && r.tree !== tree);
  }
  async start(tree: string, input: Launch) {
    const cwd = this.project.directory(tree);
    if (this.prompting || [...this.rows.values()].filter(r => r.child).length >= 4) throw Error('请先完成确认或停止部分任务。');
    if (!input || typeof input !== 'object') throw Error('无效命令。');
    this.generations.set(tree, this.generations.get(tree) ?? 0);
    const generation = this.generations.get(tree);
    this.prompting = true;
    try {
      const { command, shell, toolDir } = input;
      if (typeof command !== 'string' || !command.trim() || command.length > 3000 || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(command) || typeof shell !== 'string' || !Object.hasOwn(shellPaths, shell) || (toolDir !== undefined && (typeof toolDir !== 'string' || !trustedPath.includes(toolDir) || inside(cwd, toolDir)))) throw Error('无效命令或环境。');
      const args = shell === 'PowerShell' ? ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command] : shell === 'CMD' ? ['/d', '/s', '/c', command] : ['-c', command];
      const binary = shellPaths[shell];
      if (!await executable(binary)) throw Error('此命令解释器未安装。');
      if (!await this.approve('运行本地命令 / Run local command', `以当前用户身份执行，可能修改项目外文件、访问网络和本机数据。只运行可信命令。\nNot sandboxed. Only run trusted code.\n${cwd}\n${binary}\nPATH+: ${toolDir || '—'}\n\n${command}`)) { this.record(tree, 'denied'); return null; }
      if (this.generations.get(tree) !== generation || await realpath(cwd) !== cwd || this.project.directory(tree) !== cwd) throw Error('项目授权已改变。');
      const id = randomUUID(); const job: Job = { id, title: shell, command, state: 'running', started: Date.now(), output: '' };
      if (this.rows.size >= 16) { for (const [old, r] of this.rows) if (!r.child) { this.rows.delete(old); break; } }
      const child = spawn(binary, args, { cwd, env: cleanEnv(toolDir, cwd), detached: !win, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      const row: { tree: string; job: Job; child?: ChildProcess } = { tree, job, child }; this.rows.set(id, row); this.record(tree, `start ${id} ${shell}`);
      const append = (chunk: string) => { job.output = (job.output + chunk.replace(/\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|$))/g, '')).slice(-96000); };
      const out = new StringDecoder('utf8'), err = new StringDecoder('utf8');
      child.stdout!.on('data', (chunk: Buffer) => append(out.write(chunk))); child.stderr!.on('data', (chunk: Buffer) => append(err.write(chunk)));
      const timeout = setTimeout(() => { if (row.child) { append('\nTimeout (1 hour)'); job.state = 'stopping'; terminate(child); } }, 60 * 60 * 1000); timeout.unref();
      child.on('error', () => { append('\n无法启动命令 / Unable to launch.'); job.state = 'error'; });
      child.on('close', code => { clearTimeout(timeout); append(out.end()); append(err.end()); job.code = code ?? undefined; job.state = job.state === 'stopping' ? 'stopped' : code === 0 ? 'done' : 'error'; job.finished = Date.now(); row.child = undefined; this.record(tree, `finish ${id} ${job.state}`); });
      return id;
    } finally { this.prompting = false; }
  }
}
