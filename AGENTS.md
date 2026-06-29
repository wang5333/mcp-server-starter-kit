# AGENTS.md

## Purpose

This repository contains MCP Server Starter Kit, a bilingual CLI for AI-agent workflows.

中文：本仓库是 MCP Server 脚手架，用于辅助 AI agent 更稳定地处理代码仓库。

## Commands

- `npm test`: run syntax checks and tests.
- `node bin/mcp-server-starter-kit.js --help`: inspect CLI usage.

## Editing Rules

- Keep the CLI dependency-free unless clearly justified.
- Keep user-facing output bilingual.
- Update tests when command behavior changes.

## 验证规则

- 修改命令行为后必须运行 `npm test`。
- README 和生成报告必须保留中英文。
