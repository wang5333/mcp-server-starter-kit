# MCP Server Starter Kit

Scaffold a dependency-free local MCP server for repository context and safe file reads.

中文：生成零运行时依赖的本地 MCP Server，暴露仓库上下文和安全文件读取。

## Why / 为什么

AI coding agents work better with explicit repository context and exact operating instructions. This project focuses on one job and produces one useful artifact.

AI 编程代理在拥有明确仓库上下文和精确操作指令时更稳定。本项目只聚焦一个任务，输出一个有用产物。

## Install / 安装

~~~bash
npm install
npm test
~~~

No runtime dependencies. / 无运行时依赖。

## Usage / 用法

~~~bash
mcp-server-starter-kit .
~~~

Default output / 默认输出：`mcp-server/server.mjs`

Options / 参数：

- `--repo <path>`: target repository / 目标仓库
- `--input <file>`: input transcript or log / 输入对话或日志
- `--out <file>`: output file / 输出文件
- `--help`: show help / 显示帮助

## Development / 开发

~~~bash
npm test
~~~

## License / 许可证

MIT
