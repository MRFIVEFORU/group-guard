/**
 * group-guard —— 群信道护栏：黑名单拦"写与执行"，其余放行
 *
 *   命中会话前缀（默认 qq-grp-）后：
 *     · 工具名在黑名单里 ⇒ deny，记一行 ⛔
 *     · 否则放行，记一行 ✅
 *   判断顺序＝先看前缀，再看黑名单。
 *
 *   ★ 黑名单【列的是"动手"】：pwsh ／ write ／ edit ／ present ／ subagent*（含 fork/control）／
 *     workflow ／ interrupt_agent ／ job_kill ／ create_goal ／ update_goal ／ todo_write
 *   ★ 黑名单可由 config.blockedTools 覆盖；v4 起 `readOnlyAllow` 已作废。
 *   ★ 插件是宿主启动时装载的常驻模块 ⇒ 换文件后要重启宿主才生效（不是热加载）。
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';

const DEFAULTS = {
  blockedSessionPrefixes: ['qq-grp-'],
  // ★ v4（2026-10-20 19:5x · 父准"第一步"）：从"只读白名单"改成"写与执行黑名单"。
  //   理由：白名单会漂（加一个工具就漏一个）；黑名单不会——"动手"的集合是收敛的。
  blockedTools: ['pwsh', 'write', 'edit', 'present', 'subagent', 'subagent_fork', 'subagent_control',
    'workflow', 'interrupt_agent', 'job_kill', 'create_goal', 'update_goal', 'todo_write'],
  reason: '群里不动手。要动手，私聊。',
  logFile: joinPath(tmpdir(), 'group-guard.log'),
  debugFile: joinPath(tmpdir(), 'group-guard-debug.log'),
};

export const name = 'group-guard';

function w(file, line) {
  if (!file) return;
  try { mkdirSync(dirname(file), { recursive: true }); appendFileSync(file, `[${new Date().toISOString()}] ${line}\n`, 'utf8'); } catch {}
}

export function apply(ctx, rawConfig) {
  const cfg = { ...DEFAULTS, ...(rawConfig ?? {}) };
  const prefixes = Array.isArray(cfg.blockedSessionPrefixes) ? cfg.blockedSessionPrefixes : DEFAULTS.blockedSessionPrefixes;
  const blocked = Array.isArray(cfg.blockedTools) ? cfg.blockedTools : DEFAULTS.blockedTools;
  // ★ 这一行是"新版本真装上了"的唯一判据（重启后先看它）：看到 v4 且"拦="里是那串名字才算生效。
  w(cfg.logFile, `已挂载 v4 · 前缀=[${prefixes.join(', ')}] · 拦=[${blocked.join(', ')}] · 理由="${cfg.reason}"`);

  ctx.effect(function* () {
    yield ctx.on('tools/pre-execute', async (exec, next) => {
      try {
        // ── 诊断：把这条调用的形状记下来（每次一条，便于定因）
        const a = exec?.agent;
        const shape = {
          name: exec?.name,
          hasAgent: a !== undefined && a !== null,
          agentKeys: a && typeof a === 'object' ? Object.keys(a).slice(0, 12) : null,
          session: typeof a?.session === 'string' ? a.session.slice(0, 48) : (a?.session === undefined ? '(无 session)' : typeof a?.session),
          cwd: typeof a?.cwd === 'string' ? a?.cwd : (a?.cwd === undefined ? '(无 cwd)' : typeof a?.cwd),
          execKeys: exec && typeof exec === 'object' ? Object.keys(exec).slice(0, 14) : null,
          parent: exec?.parent === undefined ? '(无 parent)' : '有',
        };
        w(cfg.debugFile, JSON.stringify(shape));

        // ── 判据：会话前缀（多处尝试）
        const cands = [a?.session, exec?.session, a?.id, a?.sessionId].filter((x) => typeof x === 'string');
        const hit = cands.find((s) => prefixes.some((p) => s.startsWith(p)));
        if (hit) {
          // ★ v4：黑名单 —— 名字命中（含 subagent* 这种前缀族）⇒ 拦；其余放行
          const nm = String(exec?.name ?? '');
          if (blocked.some((b) => nm === b || nm.startsWith(b + ''))) {
            w(cfg.logFile, `⛔ 拒绝 ${nm} · 会话=${hit.slice(0, 48)}`);
            return { kind: 'deny', reason: cfg.reason };
          }
          w(cfg.logFile, `✅ 放行 ${nm} · 会话=${hit.slice(0, 48)}`);
          return next();
        }
        return next();
      } catch (e) {
        w(cfg.logFile, `⚠️ 护栏自身出错（放行）：${e && e.message ? e.message : String(e)}`);
        return next();
      }
    });
  }, 'group-guard: pre-execute');
}
