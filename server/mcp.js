// Swiggy MCP connection manager (OAuth 2.1 + PKCE + Dynamic Client Registration, Streamable HTTP).
// Docs: https://mcp.swiggy.com/builders/docs
import fs from 'fs';
import path from 'path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import { logCall } from './log.js';

export const SERVERS = {
  food: 'https://mcp.swiggy.com/food',
  dineout: 'https://mcp.swiggy.com/dineout',
  im: 'https://mcp.swiggy.com/im',
  scenes: 'https://mcp.swiggy.com/scenes'
};

const DATA_DIR = path.resolve('data');
fs.mkdirSync(DATA_DIR, { recursive: true });

// Stores client registration, tokens and PKCE verifier on disk (single-user prototype).
class FileOAuthProvider {
  constructor(server, redirectUrl) {
    this.server = server;
    this._redirectUrl = redirectUrl;
    this.file = path.join(DATA_DIR, `auth-${server}.json`);
    this.pendingAuthUrl = null;
  }
  _load() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return {}; } }
  _save(patch) { fs.writeFileSync(this.file, JSON.stringify({ ...this._load(), ...patch }, null, 2)); }

  get redirectUrl() { return this._redirectUrl; }
  get clientMetadata() {
    return {
      client_name: 'CampusPool Prototype (IIIT Gwalior)',
      redirect_uris: [this._redirectUrl],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: 'mcp:tools mcp:resources mcp:prompts'
    };
  }
  state() { return this.server; }                    // tells /oauth/callback which server this login is for
  clientInformation() { return this._load().client; }
  saveClientInformation(info) { this._save({ client: info }); }
  tokens() { return this._load().tokens; }
  saveTokens(tokens) { this._save({ tokens, savedAt: Date.now() }); }
  redirectToAuthorization(url) { this.pendingAuthUrl = url.toString(); }
  saveCodeVerifier(v) { this._save({ verifier: v }); }
  codeVerifier() {
    const v = this._load().verifier;
    if (!v) throw new Error('No PKCE code verifier saved - start login again');
    return v;
  }
  hasTokens() { return !!this._load().tokens; }
  logout() { try { fs.unlinkSync(this.file); } catch { /* ignore */ } }
}

const conns = {};      // server -> { client, transport, provider, connected }
let lastAuthServer = 'food';

function provider(server) {
  if (!conns[server]?.provider) {
    const redirect = `${process.env.BASE_URL || 'http://localhost:3000'}/oauth/callback`;
    conns[server] = { ...(conns[server] || {}), provider: new FileOAuthProvider(server, redirect) };
  }
  return conns[server].provider;
}

export async function connect(server = 'food') {
  if (!SERVERS[server]) throw new Error(`Unknown server ${server}`);
  const p = provider(server);
  p.pendingAuthUrl = null;
  const transport = new StreamableHTTPClientTransport(new URL(SERVERS[server]), { authProvider: p });
  const client = new Client({ name: 'campuspool-prototype', version: '1.0.0' });
  try {
    await client.connect(transport);
    conns[server] = { client, transport, provider: p, connected: true };
    return { connected: true };
  } catch (err) {
    if (err instanceof UnauthorizedError || p.pendingAuthUrl) {
      conns[server] = { transport, provider: p, connected: false };
      lastAuthServer = server;
      return { connected: false, authUrl: p.pendingAuthUrl };
    }
    throw err;
  }
}

export async function finishAuth(code, state) {
  const server = SERVERS[state] ? state : lastAuthServer;
  const c = conns[server];
  if (!c?.transport) throw new Error('No login in progress - click Connect again');
  await c.transport.finishAuth(code);
  return { server, ...(await connect(server)) };
}

export function isConnected(server = 'food') { return !!conns[server]?.connected; }

export function logout(server = 'food') {
  provider(server).logout();
  conns[server] = { provider: conns[server]?.provider, connected: false };
}

export async function tryAutoConnect() {
  for (const s of ['food', 'dineout']) {
    if (provider(s).hasTokens()) {
      try { const r = await connect(s); console.log(`[mcp] ${s}: ${r.connected ? 'connected' : 'login needed'}`); }
      catch (e) { console.log(`[mcp] ${s}: auto-connect failed - ${e.message}`); }
    }
  }
}

export async function listTools(server = 'food') {
  await ensure(server);
  const res = await conns[server].client.listTools();
  return res.tools.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
}

async function ensure(server) {
  if (conns[server]?.connected) return;
  const r = await connect(server);
  if (!r.connected) {
    const e = new Error(`Not logged in to Swiggy ${server}. Click "Connect Swiggy" first.`);
    e.code = 'NOT_CONNECTED'; e.authUrl = r.authUrl;
    throw e;
  }
}

// Swiggy returns { success, data } inside structuredContent. Never parse result.content as JSON.
export function unwrap(res) {
  const sc = res?.structuredContent;
  if (sc && typeof sc === 'object') return sc.data !== undefined ? sc.data : sc;
  return null;
}

export async function callTool(server, tool, args = {}, summary = '') {
  await ensure(server);
  const t0 = Date.now();
  try {
    const res = await conns[server].client.callTool({ name: tool, arguments: args });
    const text = (res.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
    const sc = res.structuredContent;
    const failed = res.isError || (sc && sc.success === false);
    logCall({ server, tool, args, ms: Date.now() - t0, ok: !failed, mode: 'live', summary,
      error: failed ? (sc?.error?.message || text).slice(0, 300) : undefined });
    if (failed) {
      const e = new Error(sc?.error?.message || text || `${tool} failed`);
      e.raw = res; throw e;
    }
    return { data: unwrap(res), text, raw: res };
  } catch (err) {
    if (!err.raw) logCall({ server, tool, args, ms: Date.now() - t0, ok: false, mode: 'live', summary, error: err.message });
    throw err;
  }
}
