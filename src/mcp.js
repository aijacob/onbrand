// A zero-dependency MCP server over stdio, so any MCP client (Claude Desktop, Claude Code,
// Cursor, VS Code) can check, fix and write copy against the brand's voice kit.
//
//   { "mcpServers": { "onbrand": { "command": "npx", "args": ["-y", "github:aijacob/onbrand", "mcp", "--kit", "/path/onbrand.json"] } } }

import { createInterface } from 'node:readline';
import { readFile } from 'node:fs/promises';
import { loadKit, findKit } from './kit.js';
import { checkText, checkTarget } from './index.js';
import { fix } from './fix.js';
import { prompt } from './guide.js';
import { checkMarkdown } from './report.js';

const PROTOCOL = '2025-06-18';

const TOOLS = [
  {
    name: 'onbrand_check',
    description: 'Score copy against the brand voice kit (0 to 100) and list what drifts: rhythm, tone, house style, brand terms and stock phrases, with line numbers and the paragraphs to rewrite first. Pass the copy as text, or a file path.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The copy to check (Markdown, HTML or plain text).' },
        path: { type: 'string', description: 'A file to check instead of text: .md, .html, .txt, .docx or .pptx.' },
        channel: { type: 'string', description: 'Optional channel profile from the kit, e.g. "instagram" or "email".' },
      },
    },
  },
  {
    name: 'onbrand_fix',
    description: 'Apply safe, mechanical fixes to copy: exact brand term casing, the brand spelling variant and preferred words. Returns the fixed copy and the list of changes. Tone and rhythm need a rewrite instead.',
    inputSchema: {
      type: 'object',
      properties: { text: { type: 'string', description: 'The copy to fix.' } },
      required: ['text'],
    },
  },
  {
    name: 'onbrand_voice',
    description: 'Get the brand voice as a writing brief: personality, rules, brand terms, signature words, channels and examples. Read this before writing anything for the brand.',
    inputSchema: { type: 'object', properties: {} },
  },
];

async function getKit(kitPath) {
  const path = kitPath || process.env.ONBRAND_KIT || await findKit();
  if (!path) throw new Error('no voice kit found. Start the server with --kit path/to/onbrand.json, set ONBRAND_KIT, or run it in a folder with onbrand.json.');
  return loadKit(path);
}

function summary(r) {
  const head = `${r.score}/100 (${r.verdict})${r.channel ? `, channel ${r.channel}` : ''}. ${r.summary.high} high, ${r.summary.medium} medium, ${r.summary.low} low.`;
  return `${head}\n\n${checkMarkdown([r]).replace(/^# onbrand report\n\n/, '')}\n\nJSON:\n${JSON.stringify({ score: r.score, verdict: r.verdict, findings: r.findings, hotspots: r.hotspots, tone: r.tone }, null, 2)}`;
}

async function callTool(name, args = {}, kitPath) {
  const kit = await getKit(kitPath);
  if (name === 'onbrand_voice') return prompt(kit);
  if (name === 'onbrand_fix') {
    if (typeof args.text !== 'string') throw new Error('text is required');
    const res = fix(args.text, kit);
    const changes = [...new Set(res.changes)];
    return `${res.content}\n\n---\n${changes.length ? `Changes: ${changes.join(', ')}` : 'No mechanical fixes needed.'}`;
  }
  if (name === 'onbrand_check') {
    if (typeof args.path === 'string' && args.path) return summary(await checkTarget(args.path, kit, { channel: args.channel }));
    if (typeof args.text !== 'string' || !args.text.trim()) throw new Error('pass text or path');
    return summary(checkText(args.text, kit, { channel: args.channel, target: 'draft' }));
  }
  throw new Error(`unknown tool ${name}`);
}

export async function serve({ kitPath } = {}) {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const send = (msg) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...msg })}\n`);
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { send({ id: null, error: { code: -32700, message: 'Parse error' } }); continue; }
    const { id, method, params } = msg;
    if (id === undefined || id === null) continue; // notifications need no reply
    try {
      if (method === 'initialize') {
        send({ id, result: { protocolVersion: params?.protocolVersion || PROTOCOL, capabilities: { tools: {} }, serverInfo: { name: 'onbrand', version: pkg.version } } });
      } else if (method === 'ping') {
        send({ id, result: {} });
      } else if (method === 'tools/list') {
        send({ id, result: { tools: TOOLS } });
      } else if (method === 'tools/call') {
        try {
          const text = await callTool(params?.name, params?.arguments, kitPath);
          send({ id, result: { content: [{ type: 'text', text }] } });
        } catch (e) {
          send({ id, result: { content: [{ type: 'text', text: `onbrand: ${e.message}` }], isError: true } });
        }
      } else {
        send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
      }
    } catch (e) {
      send({ id, error: { code: -32603, message: e.message } });
    }
  }
}
