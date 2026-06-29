import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const TOOL = {
  "name": "mcp-server-starter-kit",
  "title": "MCP Server Starter Kit",
  "zhTitle": "MCP Server 脚手架",
  "kind": "mcp",
  "summary": "Scaffold a dependency-free local MCP server for repository context and safe file reads.",
  "zhSummary": "生成零运行时依赖的本地 MCP Server，暴露仓库上下文和安全文件读取。",
  "output": "mcp-server/server.mjs",
  "example": "mcp-server-starter-kit ."
};
const IGNORE = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage', '.next', '.turbo']);

function parseArgs(argv) {
  const args = { positional: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (item === '--help' || item === '-h') args.help = true;
    else if (item === '--repo' || item === '--cwd') args.repo = argv[++i];
    else if (item === '--input') args.input = argv[++i];
    else if (item === '--out') args.out = argv[++i];
    else if (item === '--task') args.task = argv[++i];
    else args.positional.push(item);
  }
  return args;
}

function help() {
  return [
    TOOL.title,
    TOOL.zhTitle,
    '',
    'Usage / 用法:',
    '  ' + TOOL.name + ' [text-or-path] [--repo <path>] [--input <file>] [--out <file>]',
    '',
    'Default output / 默认输出: ' + TOOL.output
  ].join('\n');
}

async function writeText(file, text) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text.endsWith('\n') ? text : text + '\n', 'utf8');
}

async function safeRead(file) {
  try { return await readFile(file, 'utf8'); } catch { return ''; }
}

async function listFiles(root, limit = 300) {
  const out = [];
  async function walk(dir) {
    if (out.length >= limit) return;
    let entries = [];
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (out.length >= limit || IGNORE.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full).replace(/\\/g, '/');
      if (entry.isDirectory()) await walk(full);
      else out.push(rel);
    }
  }
  await walk(root);
  return out;
}

function git(root, args) {
  try { return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; }
}

async function scan(root) {
  const files = await listFiles(root);
  let pkg = {};
  if (existsSync(path.join(root, 'package.json'))) {
    try { pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8')); } catch {}
  }
  const scripts = Object.entries(pkg.scripts || {}).map(([k, v]) => k + ': ' + v);
  const dirs = [...new Set(files.map((f) => f.split('/')[0]))].filter(Boolean).slice(0, 16);
  const stack = [];
  if (files.includes('package.json')) stack.push('Node.js');
  if (files.includes('tsconfig.json')) stack.push('TypeScript');
  if (files.includes('pyproject.toml') || files.includes('requirements.txt')) stack.push('Python');
  if (files.includes('go.mod')) stack.push('Go');
  if (files.includes('Cargo.toml')) stack.push('Rust');
  return { root, files, scripts, dirs, stack, commits: git(root, ['log', '--oneline', '-5']), status: git(root, ['status', '--short']) };
}

function bullets(items, empty = 'None detected / 未检测到') {
  return items && items.length ? items.map((x) => '- ' + x).join('\n') : '- ' + empty;
}

function linesMatching(text, regex, limit = 16) {
  return text.split(/\r?\n/).map((x) => x.trim()).filter((x) => regex.test(x)).slice(0, limit);
}

async function readInput(args) {
  if (args.input) return readFile(path.resolve(args.input), 'utf8');
  if (args.positional[0] && existsSync(path.resolve(args.positional[0]))) return readFile(path.resolve(args.positional[0]), 'utf8');
  return args.positional.join(' ');
}

async function agentFiles(root) {
  const ctx = await scan(root);
  const test = ctx.scripts.find((s) => /test|check|verify/i.test(s));
  const body = [
    '# AGENTS.md', '',
    '## Project Context / 项目上下文', '',
    'Generated for AI coding agents. / 为 AI 编程代理生成。', '',
    '## Stack / 技术栈', '', bullets(ctx.stack), '',
    '## Directories / 目录', '', bullets(ctx.dirs), '',
    '## Commands / 命令', '', bullets(ctx.scripts, 'No package scripts detected / 未检测到 package scripts'), '',
    '## Rules / 规则', '',
    '- Read nearby files before editing. / 修改前阅读相邻文件。',
    '- Keep changes focused. / 保持改动聚焦。',
    '- Verify before claiming completion. / 声称完成前先验证。',
    '- Preferred verification / 推荐验证: ' + (test || 'check project docs / 查看项目文档'), ''
  ].join('\n');
  await writeText(path.join(root, 'AGENTS.md'), body);
  await writeText(path.join(root, 'CLAUDE.md'), body.replace('# AGENTS.md', '# CLAUDE.md'));
  await writeText(path.join(root, '.cursor', 'rules', 'agent-rules.mdc'), ['---', 'description: AI coding rules', 'globs: **/*', '---', '', body].join('\n'));
  await writeText(path.join(root, 'AI_CONTEXT.md'), ['# AI_CONTEXT.md', '', '## Files / 文件', '', bullets(ctx.files.slice(0, 80)), ''].join('\n'));
  return path.join(root, 'AGENTS.md');
}

async function handoff(root, args) {
  const text = await readInput(args);
  const requests = linesMatching(text, /(user|用户|需求|request|asked|要|想)/i);
  const commands = linesMatching(text, /(^|\s)(npm|node|git|pnpm|yarn|python|pytest|go|cargo)\b/i);
  const failures = linesMatching(text, /(error|failed|exception|失败|报错|无法|不能)/i);
  const out = path.resolve(root, args.out || 'HANDOFF.md');
  await writeText(out, ['# AI Handoff Summary / AI 交接摘要', '', '## Goal / 目标', '', requests[0] || 'Continue the previous task. / 继续上一个任务。', '', '## Requests / 需求', '', bullets(requests), '', '## Evidence / 证据', '', bullets(commands), '', '## Risks / 风险', '', bullets(failures), '', '## Next Actions / 下一步', '', '- Re-check local state. / 重新确认本地状态。', '- Continue from the current goal. / 从当前目标继续。', '- Run verification. / 运行验证。', ''].join('\n'));
  return out;
}

async function memory(root, args) {
  const ctx = await scan(root);
  const readme = await safeRead(path.join(root, 'README.md'));
  const name = (readme.match(/^#\s+(.+)$/m) || [null, path.basename(root)])[1];
  const out = path.resolve(root, args.out || 'MEMORY.md');
  await writeText(out, ['# Repo Memory / 仓库长期记忆', '', '- Name / 名称: ' + name, '- Root / 根目录: ' + root, '- Stack / 技术栈: ' + (ctx.stack.join(', ') || 'Unknown / 未知'), '', '## Commands / 命令', '', bullets(ctx.scripts), '', '## Structure / 结构', '', bullets(ctx.dirs), '', '## Recent Git / 近期提交', '', bullets(ctx.commits ? ctx.commits.split(/\r?\n/) : []), '', '## Notes / 备注', '', '- Keep this file updated after important decisions. / 重要决策后更新本文件。', ''].join('\n'));
  return out;
}

async function audit(root, args) {
  const text = await readInput(args);
  const commands = linesMatching(text, /(^|[>$]\s*)(npm|node|git|pnpm|yarn|python|pytest|go|cargo|powershell|cmd)\b/i, 30);
  const failures = linesMatching(text, /(exit code: [1-9]|error|exception|failed|失败|报错)/i, 30);
  const out = path.resolve(root, args.out || 'AUDIT.md');
  await writeText(out, ['# AI Tool Call Audit / AI 工具调用审计', '', '- Commands detected / 检测到命令: ' + commands.length, '- Failures detected / 检测到失败: ' + failures.length, '', '## Commands / 命令', '', bullets(commands), '', '## Failures / 失败', '', bullets(failures), '', '## Review / 审计建议', '', '- Match every edit with verification. / 每个改动都要对应验证。', '- Investigate repeated failures first. / 优先处理重复失败。', ''].join('\n'));
  return out;
}

async function plan(root, args) {
  const ctx = await scan(root);
  const task = args.task || args.positional.join(' ') || 'Implement the requested change';
  const verify = ctx.scripts.find((s) => /test|check|verify/i.test(s));
  const out = path.resolve(root, args.out || 'TASK_PLAN.md');
  await writeText(out, ['# Agent Task Plan / Agent 任务计划', '', '## Request / 需求', '', task, '', '## Checklist / 清单', '', '- [ ] Inspect related files. / 阅读相关文件。', '- [ ] Define the smallest behavior change. / 定义最小行为改动。', '- [ ] Add or update tests. / 添加或更新测试。', '- [ ] Implement. / 实现。', '- [ ] Verify: ' + (verify || 'use documented test command / 使用文档里的测试命令'), '- [ ] Summarize risks. / 总结风险。', '', '## Files to Inspect / 优先文件', '', bullets(ctx.files.filter((f) => /^(src|app|lib|test|tests|README|package)/i.test(f)).slice(0, 30)), ''].join('\n'));
  return out;
}

async function mcp(root, args) {
  const target = path.resolve(root, args.out || 'mcp-server');
  const server = [
    "// Local MCP repository server. / 本地 MCP 仓库服务。",
    "import { readFile, readdir, stat } from 'node:fs/promises';",
    "import path from 'node:path';",
    "const ROOT = process.env.MCP_REPO_ROOT || process.cwd();",
    "async function listFiles(dir = ROOT) { const out = []; for (const e of await readdir(dir, { withFileTypes: true })) { if (['.git','node_modules'].includes(e.name)) continue; const full = path.join(dir, e.name); const rel = path.relative(ROOT, full).replace(/\\\\/g, '/'); if (e.isDirectory()) out.push(...await listFiles(full)); else out.push(rel); } return out.slice(0, 200); }",
    "function safe(p) { const full = path.resolve(ROOT, p || '.'); if (!full.startsWith(path.resolve(ROOT))) throw new Error('Path escapes repo root'); return full; }",
    "const tools = { repo_context: async () => ({ root: ROOT, files: await listFiles() }), read_repo_file: async (a = {}) => ({ path: a.path, text: await readFile(safe(a.path), 'utf8') }) };",
    "process.stdin.setEncoding('utf8'); let buf = ''; process.stdin.on('data', c => { buf += c; let i; while ((i = buf.indexOf('\\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) handle(line); } });",
    "async function handle(line) { const req = JSON.parse(line); try { const info = await stat(ROOT); const fn = tools[req.method]; if (!info.isDirectory() || !fn) throw new Error('Unknown method'); process.stdout.write(JSON.stringify({ id: req.id, result: await fn(req.params) }) + '\\n'); } catch (e) { process.stdout.write(JSON.stringify({ id: req.id, error: e.message }) + '\\n'); } }"
  ].join('\n');
  await writeText(path.join(target, 'package.json'), JSON.stringify({ name: path.basename(root) + '-mcp-server', version: '0.1.0', type: 'module', private: true, scripts: { start: 'node server.mjs', check: 'node --check server.mjs' } }, null, 2));
  await writeText(path.join(target, 'server.mjs'), server);
  await writeText(path.join(target, 'README.md'), ['# Local MCP Server Starter', '', 'Expose repository context to AI tools. / 把仓库上下文暴露给 AI 工具。', '', 'Run / 运行: npm start', ''].join('\n'));
  return path.join(target, 'server.mjs');
}

function risk(file) {
  if (/package\.json|lock/.test(file)) return 'Dependency or script risk / 依赖或脚本风险';
  if (/src|app|lib/.test(file)) return 'Runtime behavior risk / 运行时行为风险';
  if (/test|spec/.test(file)) return 'Test expectation risk / 测试预期风险';
  if (/README|AGENTS|CLAUDE|prompt|rules/i.test(file)) return 'Instruction risk / 指令风险';
  return 'Manual review / 手动复查';
}

async function guard(root, args) {
  const ctx = await scan(root);
  const changed = ctx.status ? ctx.status.split(/\r?\n/).map((x) => x.slice(3).trim()).filter(Boolean) : [];
  const verify = ctx.scripts.find((s) => /test|check|verify/i.test(s));
  const out = path.resolve(root, args.out || 'REGRESSION.md');
  await writeText(out, ['# AI Regression Guard / AI 回归风险守卫', '', '## Changed Files / 变更文件', '', bullets(changed), '', '## Risk Map / 风险映射', '', bullets(changed.map((f) => f + ' => ' + risk(f))), '', '## Required Verification / 必须验证', '', '- ' + (verify || 'Run documented test command / 运行文档中的测试命令'), ''].join('\n'));
  return out;
}

async function lint(root, args) {
  const files = (await listFiles(root)).filter((f) => /(^|\/)(AGENTS|CLAUDE|README)\.md$/i.test(f) || /\.cursor\/rules\//.test(f) || /prompt|instruction|rules/i.test(f));
  const issues = [];
  for (const file of files) {
    const text = await safeRead(path.join(root, file));
    if (/TODO|TBD|待定/.test(text)) issues.push(file + ': placeholder text / 占位内容');
    if (/never run tests|do not run tests/i.test(text) && /run tests|npm test|pytest/i.test(text)) issues.push(file + ': conflicting test instruction / 测试指令冲突');
    if (!/(npm test|npm run check|pytest|node --test|cargo test|go test)/i.test(text)) issues.push(file + ': missing verification command / 缺少验证命令');
  }
  const out = path.resolve(root, args.out || 'INSTRUCTION_REPORT.md');
  await writeText(out, ['# Prompt/Instruction Lint Report / Prompt 与指令检查报告', '', '## Files Checked / 已检查文件', '', bullets(files), '', '## Issues / 问题', '', bullets(issues, 'No obvious issues detected / 未检测到明显问题'), ''].join('\n'));
  return out;
}

export async function run(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) return help();
  const pathKinds = ['agentFiles', 'memory', 'mcp', 'guard', 'lint'];
  const root = path.resolve(args.repo || (pathKinds.includes(TOOL.kind) && args.positional[0] && !args.positional[0].includes(' ') ? args.positional[0] : process.cwd()));
  let out;
  if (TOOL.kind === 'agentFiles') out = await agentFiles(root);
  else if (TOOL.kind === 'handoff') out = await handoff(root, args);
  else if (TOOL.kind === 'memory') out = await memory(root, args);
  else if (TOOL.kind === 'audit') out = await audit(root, args);
  else if (TOOL.kind === 'plan') out = await plan(root, args);
  else if (TOOL.kind === 'mcp') out = await mcp(root, args);
  else if (TOOL.kind === 'guard') out = await guard(root, args);
  else if (TOOL.kind === 'lint') out = await lint(root, args);
  else throw new Error('Unsupported kind: ' + TOOL.kind);
  return TOOL.title + ' complete / ' + TOOL.zhTitle + ' 已完成: ' + out;
}

export async function main() { console.log(await run()); }
