// Keeps a rolling log of every Swiggy MCP tool call so the UI can show a live "MCP calls" side panel.
const calls = [];
let seq = 0;

export function logCall({ server, tool, args, ms, ok, mode, summary, error }) {
  calls.unshift({
    id: ++seq,
    time: new Date().toISOString(),
    server, tool, args, ms, ok, mode, summary, error
  });
  if (calls.length > 200) calls.pop();
}

export function getLog(sinceId = 0) {
  return calls.filter(c => c.id > sinceId);
}
