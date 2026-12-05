# group-guard

> **这是一个 AGENT 方向的仓库** —— DSH（DeepSeek Harness）插件：群信道护栏：拦「写与执行」，其余放行。


DSH 宿主插件：**群信道护栏**——群会话里拦"写与执行"，其余放行。

## 它解决什么

群聊是"一群人在场"的信道，agent 动一次手（跑命令、写文件、起子任务）就是替所有人做了决定。本插件按会话前缀识别群信道，命中后对**动手类工具**一律 deny，并在日志里记一行；只读类工具照走。

## 装法

```powershell
# 1) 放进插件目录（或 file: 依赖）
New-Item -ItemType Junction -Path "$env:USERPROFILE\.dsh\profiles\web\node_modules\group-guard" -Target "<你的目录>"

# 2) profile 的 cordis.patch.yml 末尾加：
- insert:
    - id: group-guard
      name: group-guard
      config:
        blockedSessionPrefixes: [qq-grp-]

# 3) 重启宿主
```

## 判断顺序

1. 会话 id 是否命中 `blockedSessionPrefixes`；
2. 命中后，工具名是否在 `blockedTools` 里 ⇒ **deny**（记 ⛔）；否则放行（记 ✅）。

黑名单列的是"动手"：`pwsh / write / edit / present / subagent* / workflow / interrupt_agent / job_kill / create_goal / update_goal / todo_write`。

## 配置项

| 键 | 默认 | 说明 |
|---|---|---|
| `blockedSessionPrefixes` | `['qq-grp-']` | 群信道前缀 |
| `blockedTools` | 见上 | 拦截名单（覆盖默认） |
| `reason` | `群里不动手。要动手，私聊。` | 拒绝理由 |
| `logFile` | `<临时目录>/group-guard.log` | 判定日志 |

## 边界

- 只按前缀识别群信道，不解析消息内容；
- 只拦"动手类"，不拦读取与搜索；
- 插件随宿主启动装载 ⇒ 换文件要重启。

*MIT*
