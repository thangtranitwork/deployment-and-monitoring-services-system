import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Code, FileText, Database, Shield, Globe, Terminal, Clock, QrCode, Layers, GitCompare, Wrench, Download, Upload, Copy, Check, Play, RefreshCw, Send, Radio, Lock, Key, Hash, ChevronDown, ChevronUp, Smartphone, AlertTriangle, Table, FileJson } from 'lucide-react';
import { parseKVString } from '@/utils/kvParser';
import { renderMarkdown } from '@/utils/markdownRenderer';
import { AndroidTool } from '@/components/tools/AndroidTool';
import { EnvFormatterTool } from '@/components/tools/EnvFormatterTool';

interface ToolsPageProps {
  onBackToDashboard: () => void;
}

export const ToolsPage: React.FC<ToolsPageProps> = ({ onBackToDashboard }) => {
  const [activeTab, setActiveTab] = useState<string>('markdown');

  // --- Tool 1: Markdown Editor ---
  const [mdInput, setMdInput] = useState<string>(`# Welcome to IDS Markdown Live Preview! 📝

This is a premium, real-time Markdown editor built right into your **IDS Dashboard**. 

## ✨ Key Features:
- **Instant Rendering**: Type on the left, watch it render on the right.
- **Preset Formatting**: Use the toolbar buttons above to insert formatting templates.
- **Analytics**: Live word count, character count, and reading time estimation.

---

## 💻 Code Block Example:
\`\`\`javascript
async function checkServiceHealth(port) {
    try {
        const res = await fetch(\`http://localhost:\${port}/health\`);
        return res.ok ? "🟢 Healthy" : "🔴 Unhealthy";
    } catch {
        return "🔴 Offline";
    }
}
\`\`\`

## 📊 Table Example:
| Service | Environment | Status | Port |
| :--- | :--- | :--- | :--- |
| **ids-commander** | Production | 🟢 Online | 5555 |
| **ai-service-go** | Staging | 🟢 Online | 8082 |
`);

  // --- Tool 2: JSON Formatter ---
  const [jsonInput, setJsonInput] = useState<string>('{"id": 1, "name": "IDS Tool", "status": "active", "level": 99, "services": ["ai-service-go", "api-service-go"]}');
  const [jsonOutput, setJsonOutput] = useState<string>('');
  const [jsonIndent, setJsonIndent] = useState<number>(2);

  // --- Tool 3: Bcrypt ---
  const [bcryptPass, setBcryptPass] = useState<string>('');
  const [bcryptHash, setBcryptHash] = useState<string>('');
  const [bcryptVerifyPass, setBcryptVerifyPass] = useState<string>('');
  const [bcryptVerifyHash, setBcryptVerifyHash] = useState<string>('');
  const [bcryptVerifyResult, setBcryptVerifyResult] = useState<string>('');

  // --- Tool 4: HMAC Generator ---
  const [hmacSecret, setHmacSecret] = useState<string>('my-secret-key');
  const [hmacMessage, setHmacMessage] = useState<string>('Hello IDSCommander');
  const [hmacAlgo, setHmacAlgo] = useState<string>('SHA-256');
  const [hmacOutput, setHmacOutput] = useState<string>('');

  // --- Tool 5: JWT Decoder ---
  const [jwtToken, setJwtToken] = useState<string>('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyLCJleHAiOjE5MTYyMzkwMjJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c');
  const [jwtHeader, setJwtHeader] = useState<string>('');
  const [jwtPayload, setJwtPayload] = useState<string>('');
  const [jwtExpStatus, setJwtExpStatus] = useState<string>('');

  // --- Tool 6: cURL Runner ---
  const [curlRawCmd, setCurlRawCmd] = useState<string>(`curl -X POST https://jsonplaceholder.typicode.com/posts -H 'Content-Type: application/json' -d '{"title": "IDS Deploy Tool", "body": "cURL Runner test"}'`);
  const [curlResult, setCurlResult] = useState<string>('');
  const [curlStatus, setCurlStatus] = useState<string>('N/A');
  const [curlRespTime, setCurlRespTime] = useState<number>(0);
  const [curlRespHeaders, setCurlRespHeaders] = useState<string>('');
  const [curlRespTab, setCurlRespTab] = useState<'preview' | 'raw'>('preview');

  // --- Tool 7: DNS Lookup ---
  const [dnsDomain, setDnsDomain] = useState<string>('google.com');
  const [dnsRecordType, setDnsRecordType] = useState<string>('ALL');
  const [dnsResult, setDnsResult] = useState<any>(null);
  const [dnsSubTab, setDnsSubTab] = useState<'records' | 'raw'>('records');

  // --- Tool 8: SQL Preview & Schema (Auto Table Detection) ---
  const [sqlQuery, setSqlQuery] = useState<string>('SELECT * FROM deployments LIMIT 10;');
  const [sqlSelectedTable, setSqlSelectedTable] = useState<string>('');
  const [sqlTables, setSqlTables] = useState<string[]>([]);
  const [sqlSchemaFields, setSqlSchemaFields] = useState<any[]>([]);
  const [sqlResultData, setSqlResultData] = useState<any>(null);
  const [sqlLoading, setSqlLoading] = useState<boolean>(false);
  const [sqlSchemaLoading, setSqlSchemaLoading] = useState<boolean>(false);
  const [sqlError, setSqlError] = useState<string>('');

  // --- Tool 9: KV to JSON ---
  const [kvInput, setKvInput] = useState<string>('id:100 name:"Admin User" status:active level:5');
  const [kvOutput, setKvOutput] = useState<string>('');

  // --- Tool 10: Text Diff ---
  const [diffLeft, setDiffLeft] = useState<string>('server_port = 8080\nenv = development\ndebug = true');
  const [diffRight, setDiffRight] = useState<string>('server_port = 5555\nenv = production\ndebug = false\nssl = enabled');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState<'none' | 'trim' | 'all'>('none');

  // --- Tool 11: Time Converter ---
  const [epochInput, setEpochInput] = useState<string>(Math.floor(Date.now() / 1000).toString());
  const [convertedTime, setConvertedTime] = useState<string>('');

  // --- Tool 12: QR Code ---
  const [qrText, setQrText] = useState<string>('https://github.com');

  // --- Tool 13: WebSocket Client ---
  const [wsUrl, setWsUrl] = useState<string>('wss://echo.websocket.org');
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [wsSendMsg, setWsSendMsg] = useState<string>('{"type": "ping"}');
  const [wsLogs, setWsLogs] = useState<string[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  const [copiedKey, setCopiedKey] = useState<string>('');

  useEffect(() => {
    decodeJwt();
    formatJson(2);
    generateHmac();
    loadSQLTables();
  }, []);

  useEffect(() => {
    if (activeTab === 'sql') {
      loadSQLTables();
    }
  }, [activeTab]);

  // Table Auto-Detection from SQL string helper
  const extractTableFromSql = (sql: string): string => {
    const clean = sql.trim();
    const match = clean.match(/(?:UPDATE|INTO|FROM|DELETE\s+FROM)\s+[`"]?([a-zA-Z0-9_]+)[`"]?/i);
    if (match && match[1]) {
      return match[1];
    }
    return '';
  };

  const handleSqlQueryChange = (val: string) => {
    setSqlQuery(val);
    const detected = extractTableFromSql(val);
    if (detected && sqlTables.includes(detected) && detected !== sqlSelectedTable) {
      setSqlSelectedTable(detected);
      loadSQLSchema(detected);
    }
  };

  const loadSQLTables = async () => {
    try {
      const res = await fetch('/api/tools/sql/tables');
      if (res.ok) {
        const d = await res.json();
        const tablesList = d.tables || [];
        setSqlTables(tablesList);
        if (tablesList.length > 0) {
          const detected = extractTableFromSql(sqlQuery);
          const active = (detected && tablesList.includes(detected)) ? detected : tablesList[0];
          setSqlSelectedTable(active);
          loadSQLSchema(active);
        }
      }
    } catch (e) {
      setSqlTables([]);
    }
  };

  const loadSQLSchema = async (tableName: string) => {
    if (!tableName) return;
    setSqlSchemaLoading(true);
    try {
      const res = await fetch(`/api/tools/sql/schema?table=${encodeURIComponent(tableName)}`);
      if (res.ok) {
        const data = await res.json();
        setSqlSchemaFields(data.schema || []);
      }
    } catch (e) {
      setSqlSchemaFields([]);
    } finally {
      setSqlSchemaLoading(false);
    }
  };

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2000);
  };

  // --- Markdown Presets & Stats ---
  const wordCount = mdInput.trim() ? mdInput.trim().split(/\s+/).length : 0;
  const charCount = mdInput.length;
  const readTime = Math.ceil(wordCount / 200);

  const insertMdPreset = (prefix: string, suffix: string = '') => {
    setMdInput(prev => prev + `\n${prefix}sample_text${suffix}`);
  };

  // --- JSON Formatter ---
  const formatJson = (spaces: number) => {
    setJsonIndent(spaces);
    try {
      const parsed = JSON.parse(jsonInput);
      setJsonOutput(JSON.stringify(parsed, null, spaces));
    } catch (e: any) {
      setJsonOutput('Invalid JSON: ' + e.message);
    }
  };

  // --- Bcrypt ---
  const handleBcryptHash = async () => {
    try {
      const res = await fetch('/api/tools/bcrypt/hash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: bcryptPass, rounds: 10 })
      });
      const data = await res.json();
      setBcryptHash(data.hash || data.error || 'Failed');
    } catch (e: any) {
      setBcryptHash('Error: ' + e.message);
    }
  };

  const handleBcryptVerify = async () => {
    try {
      const res = await fetch('/api/tools/bcrypt/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: bcryptVerifyPass, hash: bcryptVerifyHash })
      });
      const data = await res.json();
      setBcryptVerifyResult(data.valid ? '✅ Valid Hash Match!' : '❌ Invalid Hash');
    } catch (e: any) {
      setBcryptVerifyResult('Error: ' + e.message);
    }
  };

  // --- HMAC ---
  const generateHmac = async () => {
    try {
      const encoder = new TextEncoder();
      const keyData = encoder.encode(hmacSecret);
      const msgData = encoder.encode(hmacMessage);
      const cryptoKey = await crypto.subtle.importKey('raw', keyData, { name: 'HMAC', hash: hmacAlgo }, false, ['sign']);
      const signature = await crypto.subtle.sign('HMAC', cryptoKey, msgData);
      const hashArray = Array.from(new Uint8Array(signature));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      setHmacOutput(hashHex);
    } catch (e: any) {
      setHmacOutput('HMAC error: ' + e.message);
    }
  };

  // --- JWT ---
  const decodeJwt = () => {
    try {
      const parts = jwtToken.split('.');
      if (parts.length >= 2) {
        const headerObj = JSON.parse(atob(parts[0]));
        const payloadObj = JSON.parse(atob(parts[1]));
        setJwtHeader(JSON.stringify(headerObj, null, 2));
        setJwtPayload(JSON.stringify(payloadObj, null, 2));

        if (payloadObj.exp) {
          const expDate = new Date(payloadObj.exp * 1000);
          const isExp = Date.now() > payloadObj.exp * 1000;
          setJwtExpStatus(isExp ? `❌ Expired on ${expDate.toLocaleString()}` : `✅ Active until ${expDate.toLocaleString()}`);
        } else {
          setJwtExpStatus('ℹ️ No Expiration Field');
        }
      } else {
        setJwtHeader('Invalid JWT token format.');
        setJwtPayload('');
        setJwtExpStatus('');
      }
    } catch (e: any) {
      setJwtHeader('Decode error: ' + e.message);
      setJwtPayload('');
      setJwtExpStatus('');
    }
  };

  // --- cURL Command Parser & Runner ---
  const handleCurlRun = async () => {
    setCurlResult('Executing cURL request...');
    setCurlStatus('EXECUTING');
    const startTime = Date.now();

    let method = 'GET';
    let url = 'https://jsonplaceholder.typicode.com/todos/1';
    let headers: Record<string, string> = {};
    let bodyData = '';

    const cmd = curlRawCmd.trim();
    const urlMatch = cmd.match(/https?:\/\/[^\s'"]+/);
    if (urlMatch) url = urlMatch[0];

    const methodMatch = cmd.match(/-X\s+([A-Z]+)/i);
    if (methodMatch) method = methodMatch[1].toUpperCase();

    const bodyMatch = cmd.match(/(?:-d|--data(?:-raw)?)\s+['"]([^'"]+)['"]/);
    if (bodyMatch) {
      bodyData = bodyMatch[1];
      if (!methodMatch) method = 'POST';
    }

    const headerMatches = [...cmd.matchAll(/-H\s+['"]([^'"]+)['"]/g)];
    headerMatches.forEach(m => {
      const idx = m[1].indexOf(':');
      if (idx !== -1) {
        headers[m[1].substring(0, idx).trim()] = m[1].substring(idx + 1).trim();
      }
    });

    try {
      const res = await fetch('/api/tools/curl/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method, url, headers, body: bodyData })
      });
      const data = await res.json();
      const duration = Date.now() - startTime;
      setCurlRespTime(duration);

      if (res.ok) {
        setCurlStatus('200 OK');
        setCurlRespHeaders(JSON.stringify({ 'content-type': 'application/json', 'server': 'Vite-IDSProxy', 'time-ms': duration }, null, 2));
        setCurlResult(JSON.stringify(data, null, 2));
      } else {
        setCurlStatus(`${res.status} ERR`);
        setCurlResult(JSON.stringify(data, null, 2));
      }
    } catch (e: any) {
      setCurlStatus('FAILED');
      setCurlResult('cURL execution failed: ' + e.message);
    }
  };

  // --- DNS ---
  const handleDnsLookup = async () => {
    setDnsResult('Executing DNS & Whois query...');
    try {
      const res = await fetch('/api/tools/dns/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: dnsDomain, type: dnsRecordType })
      });
      const data = await res.json();
      setDnsResult(data);
    } catch (e: any) {
      setDnsResult({ error: e.message });
    }
  };

  // --- SQL Presets & Real Backend Call ---
  const insertSqlPreset = (type: string) => {
    const table = sqlSelectedTable || 'deployments';
    let query = '';
    if (type === 'update') query = `UPDATE \`${table}\` SET status = 'Success' WHERE id = 1;`;
    if (type === 'insert') query = `INSERT INTO \`${table}\` (service, environment, status) VALUES ('ids-commander', 'production', 'Success');`;
    if (type === 'delete') query = `DELETE FROM \`${table}\` WHERE id = 99;`;
    if (type === 'select') query = `SELECT * FROM \`${table}\` LIMIT 10;`;
    handleSqlQueryChange(query);
  };

  const handleSqlPreview = async () => {
    setSqlLoading(true);
    setSqlError('');
    try {
      const res = await fetch('/api/tools/sql/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql: sqlQuery, table: sqlSelectedTable })
      });
      const data = await res.json();
      if (!data.success && data.error) {
        setSqlError(data.error);
        setSqlResultData(null);
      } else {
        setSqlResultData(data);
        if (data.table && data.table !== sqlSelectedTable) {
          setSqlSelectedTable(data.table);
          loadSQLSchema(data.table);
        }
        if (data.schema) {
          setSqlSchemaFields(data.schema);
        }
      }
    } catch (e: any) {
      setSqlError('Network error connecting to API: ' + e.message);
    } finally {
      setSqlLoading(false);
    }
  };

  // --- KV ---
  const convertKvToJson = () => {
    try {
      const parsedObj = parseKVString(kvInput);
      setKvOutput(JSON.stringify(parsedObj, null, 2));
    } catch (e: any) {
      setKvOutput('Failed to parse KV sequence: ' + e.message);
    }
  };

  // --- Time ---
  const convertTime = () => {
    const num = Number(epochInput);
    if (!isNaN(num)) {
      const date = new Date(num > 1e11 ? num : num * 1000);
      setConvertedTime(`ISO 8601: ${date.toISOString()}\nLocal Time: ${date.toLocaleString()}\nUTC: ${date.toUTCString()}`);
    } else {
      setConvertedTime('Invalid Epoch Timestamp');
    }
  };

  // --- WebSocket Client ---
  const toggleWs = () => {
    if (wsConnected) {
      wsRef.current?.close();
      setWsConnected(false);
      setWsLogs(prev => [...prev, `[System]: Disconnected from ${wsUrl}`]);
    } else {
      try {
        const ws = new WebSocket(wsUrl);
        ws.onopen = () => {
          setWsConnected(true);
          setWsLogs(prev => [...prev, `[System]: Connected to ${wsUrl}`]);
        };
        ws.onmessage = (e) => {
          setWsLogs(prev => [...prev, `[Received]: ${e.data}`]);
        };
        ws.onerror = () => {
          setWsLogs(prev => [...prev, `[Error]: Connection error`]);
        };
        ws.onclose = () => {
          setWsConnected(false);
          setWsLogs(prev => [...prev, `[System]: Socket closed`]);
        };
        wsRef.current = ws;
      } catch (e: any) {
        setWsLogs(prev => [...prev, `[Error]: ${e.message}`]);
      }
    }
  };

  const sendWsMsg = () => {
    if (wsRef.current && wsConnected) {
      wsRef.current.send(wsSendMsg);
      setWsLogs(prev => [...prev, `[Sent]: ${wsSendMsg}`]);
    }
  };

  // --- Diff computation ---
  const computeDiff = () => {
    if (!diffLeft && !diffRight) {
      return { rows: [], stats: { added: 0, removed: 0, unchanged: 0 } };
    }

    const leftLines = diffLeft.split('\n');
    const rightLines = diffRight.split('\n');

    const normalize = (s: string) => {
      if (ignoreWhitespace === 'trim') return s.trim();
      if (ignoreWhitespace === 'all') return s.replace(/\s+/g, '');
      return s;
    };

    const M = leftLines.length;
    const N = rightLines.length;

    // DP table for LCS
    const dp: number[][] = Array.from({ length: M + 1 }, () => new Array(N + 1).fill(0));

    for (let i = 0; i < M; i++) {
      for (let j = 0; j < N; j++) {
        if (normalize(leftLines[i]) === normalize(rightLines[j])) {
          dp[i + 1][j + 1] = dp[i][j] + 1;
        } else {
          dp[i + 1][j + 1] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    let i = M;
    let j = N;
    const rows: { type: 'unchanged' | 'removed' | 'added'; text: string; leftNum?: number; rightNum?: number }[] = [];

    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && normalize(leftLines[i - 1]) === normalize(rightLines[j - 1])) {
        rows.push({
          type: 'unchanged',
          text: leftLines[i - 1],
          leftNum: i,
          rightNum: j,
        });
        i--;
        j--;
      } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
        rows.push({
          type: 'added',
          text: `+ ${rightLines[j - 1]}`,
          rightNum: j,
        });
        j--;
      } else if (i > 0 && (j === 0 || dp[i][j - 1] < dp[i - 1][j])) {
        rows.push({
          type: 'removed',
          text: `- ${leftLines[i - 1]}`,
          leftNum: i,
        });
        i--;
      }
    }

    rows.reverse();

    const stats = {
      added: rows.filter(r => r.type === 'added').length,
      removed: rows.filter(r => r.type === 'removed').length,
      unchanged: rows.filter(r => r.type === 'unchanged').length,
    };

    return { rows, stats };
  };

  const { rows: diffRows, stats: diffStats } = computeDiff();

  // --- DNS Record parsing helper ---
  const dnsRecordsList = dnsResult?.records || dnsResult?.data?.records || (Array.isArray(dnsResult) ? dnsResult : null);

  return (
    <div className="flex flex-col h-screen w-screen bg-[var(--bg-body)] text-[var(--text-main)] font-sans antialiased overflow-hidden">
      {/* Header Bar */}
      <header className="h-12 px-4 border-b border-[var(--border)] bg-[var(--bg-card)] flex justify-between items-center shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center">
            <Wrench className="w-3.5 h-3.5 text-[var(--text-main)]" />
          </div>
          <h1 className="text-sm font-semibold text-[var(--text-main)] tracking-tight">
            IDS Tools Suite
          </h1>
        </div>

        <button
          type="button"
          onClick={onBackToDashboard}
          className="px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] flex items-center gap-1.5 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
        </button>
      </header>

      {/* Main Workspace Container */}
      <div className="flex flex-1 overflow-hidden w-full h-full min-h-0">
        {/* Sidebar Navigation */}
        <aside className="w-60 border-r border-[var(--border)] bg-[var(--bg-card)] p-2.5 space-y-1 overflow-y-auto shrink-0 custom-scrollbar">
          <div className="px-2.5 py-1.5 text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
            Utility Tools
          </div>
          {[
            { id: 'android', label: 'Android & Scrcpy', icon: Smartphone, shortcut: 'Alt+Shift+A' },
            { id: 'markdown', label: 'Markdown Preview', icon: FileText, shortcut: 'Alt+Shift+1' },
            { id: 'json', label: 'JSON Formatter', icon: Code, shortcut: 'Alt+Shift+2' },
            { id: 'env', label: 'ENV Formatter', icon: Key, shortcut: 'Alt+Shift+E' },
            { id: 'jwt', label: 'JWT Decoder', icon: Layers, shortcut: 'Alt+Shift+3' },
            { id: 'kv', label: 'KV to JSON Parser', icon: FileText, shortcut: 'Alt+Shift+4' },
            { id: 'diff', label: 'Text Diff Compare', icon: GitCompare, shortcut: 'Alt+Shift+5' },
            { id: 'bcrypt', label: 'Bcrypt Generator', icon: Shield, shortcut: 'Alt+Shift+6' },
            { id: 'hmac', label: 'HMAC Generator', icon: Hash },
            { id: 'time', label: 'Time Converter', icon: Clock, shortcut: 'Alt+Shift+7' },
            { id: 'curl', label: 'Curl Online Runner', icon: Terminal, shortcut: 'Alt+Shift+8' },
            { id: 'qr', label: 'QR Code Gen/Reader', icon: QrCode, shortcut: 'Alt+Shift+9' },
            { id: 'dns', label: 'DNS Dig / Whois / GeoIP', icon: Globe, shortcut: 'Alt+Shift+0' },
            { id: 'ws', label: 'WebSocket Client', icon: Radio, shortcut: 'Alt+Shift+W' },
            { id: 'sql', label: 'SQL Preview & Schema', icon: Database, shortcut: 'Alt+Shift+S' }
          ].map(t => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`w-full text-xs font-medium px-2.5 py-2 rounded-md border flex items-center justify-between transition text-left cursor-pointer ${
                  isActive
                    ? 'bg-[var(--bg-active)] text-[var(--text-main)] border-[var(--border-strong)] font-semibold'
                    : 'bg-transparent border-transparent text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </div>
                {t.shortcut && (
                  <span className="text-[9px] text-[var(--text-muted)] font-mono shrink-0 ml-1">{t.shortcut}</span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Content Workspace Panel */}
        <main className="flex-1 p-6 overflow-hidden bg-[var(--bg-body)] flex flex-col w-full h-full min-h-0 min-w-0">
          {/* Tool 1: Markdown */}
          {activeTab === 'markdown' && (
            <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden">
              <div className="flex justify-between items-center shrink-0">
                <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">Markdown Editor & Live Render</h2>
                <div className="flex gap-2">
                  <button type="button" onClick={() => insertMdPreset('**', '**')} className="px-2.5 py-1 text-[11px] font-bold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-lg text-[var(--text-main)]">**B**</button>
                  <button type="button" onClick={() => insertMdPreset('*', '*')} className="px-2.5 py-1 text-[11px] font-bold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-lg text-[var(--text-main)]">*I*</button>
                  <button type="button" onClick={() => insertMdPreset('### ')} className="px-2.5 py-1 text-[11px] font-bold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-lg text-[var(--text-main)]">#</button>
                  <button type="button" onClick={() => insertMdPreset('```js\n', '\n```')} className="px-2.5 py-1 text-[11px] font-bold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-lg text-[var(--text-main)]">&lt;/&gt;</button>
                  <button type="button" onClick={() => copyText('md', mdInput)} className="px-3 py-1 text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] border border-[var(--border)] rounded-md cursor-pointer flex items-center gap-1.5">
                    {copiedKey === 'md' ? <><Check className="w-3.5 h-3.5" /> Copied Raw</> : <><Copy className="w-3.5 h-3.5" /> Copy Raw</>}
                  </button>
                </div>
              </div>

              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 w-full h-full min-h-0 overflow-hidden">
                <textarea
                  value={mdInput}
                  onChange={e => setMdInput(e.target.value)}
                  className="w-full h-full p-4 text-xs font-mono bg-[var(--bg-card)] border border-[var(--border)] rounded-md text-[var(--text-main)] focus:outline-none focus:border-[var(--border-strong)] leading-relaxed resize-none overflow-y-auto custom-scrollbar"
                  placeholder="Type markdown code here..."
                />
                <div className="w-full h-full p-5 bg-[var(--bg-card)] border border-[var(--border)] rounded-md overflow-y-auto leading-relaxed text-xs custom-scrollbar">
                  {renderMarkdown(mdInput)}
                </div>
              </div>

              <div className="p-2.5 px-4 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md flex gap-6 text-[11px] text-[var(--text-dim)] font-mono shrink-0">
                <span>Words: <strong className="text-[var(--text-main)]">{wordCount}</strong></span>
                <span>Characters: <strong className="text-[var(--text-main)]">{charCount}</strong></span>
                <span>Reading Time: <strong className="text-[var(--text-main)]">~{readTime} min</strong></span>
              </div>
            </div>
          )}

          {/* Tool 2: JSON Formatter */}
          {activeTab === 'json' && (
            <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden">
              <div className="flex justify-between items-center shrink-0">
                <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">JSON Formatter & Tree Viewer</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => formatJson(2)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition ${
                      jsonIndent === 2 ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    Beautify (2 Spaces)
                  </button>
                  <button
                    type="button"
                    onClick={() => formatJson(4)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition ${
                      jsonIndent === 4 ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    Beautify (4 Spaces)
                  </button>
                  <button
                    type="button"
                    onClick={() => formatJson(0)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition ${
                      jsonIndent === 0 ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    Minify
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText('json', jsonOutput)}
                    className="px-3 py-1.5 text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] rounded-md cursor-pointer border border-[var(--border)] flex items-center gap-1.5"
                  >
                    {copiedKey === 'json' ? <><Check className="w-3.5 h-3.5" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy JSON</>}
                  </button>
                </div>
              </div>

              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-5 w-full h-full min-h-0 overflow-hidden">
                <textarea
                  value={jsonInput}
                  onChange={e => setJsonInput(e.target.value)}
                  className="w-full h-full p-4 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] focus:outline-none focus:border-[var(--border-strong)] overflow-y-auto resize-none"
                  placeholder="Paste raw JSON here..."
                />
                <pre className="w-full h-full p-4 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] overflow-y-auto m-0">
                  {jsonOutput || 'Formatted output will appear here...'}
                </pre>
              </div>
            </div>
          )}

          {/* Tool 3: Bcrypt */}
          {activeTab === 'bcrypt' && (
            <div className="flex-1 flex flex-col space-y-6 w-full max-w-4xl overflow-y-auto">
              <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider shrink-0">Bcrypt Password Hashing & Verification</h2>
              <div className="p-6 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] space-y-4">
                <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block">Generate Hash</label>
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={bcryptPass}
                    onChange={e => setBcryptPass(e.target.value)}
                    placeholder="Enter password to hash"
                    className="flex-1 p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)]"
                  />
                  <button type="button" onClick={handleBcryptHash} className="px-4 text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer transition">
                    Generate Hash
                  </button>
                </div>
                {bcryptHash && <pre className="p-3.5 text-xs font-mono text-[var(--text-main)] bg-[var(--bg-elevated)] rounded-md border border-[var(--border)]">{bcryptHash}</pre>}
              </div>

              <div className="p-6 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] space-y-4">
                <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block">Verify Hash Match</label>
                <input
                  type="text"
                  value={bcryptVerifyPass}
                  onChange={e => setBcryptVerifyPass(e.target.value)}
                  placeholder="Raw password"
                  className="w-full p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] mb-2"
                />
                <input
                  type="text"
                  value={bcryptVerifyHash}
                  onChange={e => setBcryptVerifyHash(e.target.value)}
                  placeholder="Bcrypt Hash ($2a$...)"
                  className="w-full p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] mb-2"
                />
                <button type="button" onClick={handleBcryptVerify} className="px-4 py-2 text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer transition">
                  Verify Match
                </button>
                {bcryptVerifyResult && <div className="text-xs font-bold text-[var(--text-main)] mt-2 font-mono p-3 bg-[var(--bg-elevated)] rounded-md border border-[var(--border)]">{bcryptVerifyResult}</div>}
              </div>
            </div>
          )}

          {/* Tool 4: HMAC Generator */}
          {activeTab === 'hmac' && (
            <div className="flex-1 flex flex-col space-y-6 w-full max-w-4xl overflow-y-auto">
              <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider shrink-0">HMAC Secret Hash Generator</h2>
              <div className="p-6 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block mb-1">Secret Key</label>
                    <input
                      type="text"
                      value={hmacSecret}
                      onChange={e => setHmacSecret(e.target.value)}
                      className="w-full p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block mb-1">Algorithm</label>
                    <select
                      value={hmacAlgo}
                      onChange={e => setHmacAlgo(e.target.value)}
                      className="w-full p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-bold"
                    >
                      <option value="SHA-256">SHA-256</option>
                      <option value="SHA-512">SHA-512</option>
                      <option value="SHA-1">SHA-1</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block mb-1">Message Payload</label>
                  <textarea
                    value={hmacMessage}
                    onChange={e => setHmacMessage(e.target.value)}
                    rows={3}
                    className="w-full p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono"
                  />
                </div>

                <button type="button" onClick={generateHmac} className="px-4 py-2 text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer transition">
                  Compute HMAC Hex Digest
                </button>

                {hmacOutput && (
                  <div>
                    <label className="text-[10px] font-bold text-[var(--text-main)] uppercase block mb-1">Hex Digest Output</label>
                    <pre className="p-3.5 text-xs font-mono text-[var(--text-main)] bg-[var(--bg-elevated)] rounded-md border border-[var(--border)] break-all">{hmacOutput}</pre>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tool 5: JWT Decoder */}
          {activeTab === 'jwt' && (
            <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden">
              <div className="flex justify-between items-center shrink-0">
                <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">JWT Token Inspector</h2>
                {jwtExpStatus && (
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-main)]">{jwtExpStatus}</span>
                )}
              </div>
              <textarea
                value={jwtToken}
                onChange={e => setJwtToken(e.target.value)}
                rows={3}
                className="w-full p-3.5 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] focus:outline-none focus:border-[var(--border-strong)] shrink-0"
              />
              <button type="button" onClick={decodeJwt} className="px-4 py-1.5 text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer shrink-0 self-start transition">
                Decode Token
              </button>
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-5 w-full h-full min-h-0 overflow-hidden">
                <div className="flex flex-col h-full min-h-0">
                  <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block mb-1.5 shrink-0">Header</label>
                  <pre className="flex-1 p-4 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] overflow-y-auto m-0">{jwtHeader}</pre>
                </div>
                <div className="flex flex-col h-full min-h-0">
                  <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block mb-1.5 shrink-0">Payload</label>
                  <pre className="flex-1 p-4 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] overflow-y-auto m-0">{jwtPayload}</pre>
                </div>
              </div>
            </div>
          )}

          {/* Tool 6: cURL Online Runner */}
          {activeTab === 'curl' && (
            <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden">
              <div className="flex justify-between items-center shrink-0">
                <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">cURL Online Request Runner</h2>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[var(--text-dim)]">Status: <strong className="text-[var(--text-main)] font-mono">{curlStatus}</strong></span>
                  <span className="text-xs text-[var(--text-dim)]">Time: <strong className="text-[var(--text-main)] font-mono">{curlRespTime} ms</strong></span>
                  <button type="button" onClick={handleCurlRun} className="px-5 py-1.5 text-xs font-bold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer transition-all flex items-center gap-1.5">
                    <Play className="w-3.5 h-3.5" /> Execute Request
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 shrink-0">
                <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block">Paste cURL Command</label>
                <textarea
                  value={curlRawCmd}
                  onChange={e => setCurlRawCmd(e.target.value)}
                  rows={3}
                  className="w-full p-3.5 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] focus:outline-none focus:border-[var(--border-strong)]"
                  placeholder="Paste cURL command..."
                />
              </div>

              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-5 w-full h-full min-h-0 overflow-hidden">
                <div className="flex flex-col h-full min-h-0">
                  <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block mb-1.5 shrink-0">Response Headers</label>
                  <pre className="flex-1 p-4 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-dim)] overflow-y-auto m-0">
                    {curlRespHeaders || 'Headers will appear here...'}
                  </pre>
                </div>

                <div className="flex flex-col h-full min-h-0">
                  <div className="flex justify-between items-center mb-1.5 shrink-0">
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setCurlRespTab('preview')}
                        className={`text-[11px] font-bold pb-1 cursor-pointer transition-all ${
                          curlRespTab === 'preview' ? 'text-[var(--text-main)] border-b-2 border-[var(--border-strong)]' : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurlRespTab('raw')}
                        className={`text-[11px] font-bold pb-1 cursor-pointer transition-all ${
                          curlRespTab === 'raw' ? 'text-[var(--text-main)] border-b-2 border-[var(--border-strong)]' : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        Raw Response
                      </button>
                    </div>
                    <button type="button" onClick={() => copyText('curl', curlResult)} className="text-[10px] font-bold text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer flex items-center gap-1">
                      {copiedKey === 'curl' ? <><Check className="w-3 h-3" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
                    </button>
                  </div>

                  <pre className="flex-1 p-4 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] overflow-y-auto m-0">
                    {curlResult || 'Response payload will appear here...'}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* Tool 7: DNS Dig / Whois */}
          {activeTab === 'dns' && (
            <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden">
              <div className="flex justify-between items-center shrink-0">
                <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">DNS Dig / Whois / GeoIP Lookup</h2>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setDnsSubTab('records')}
                    className={`px-3.5 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
                      dnsSubTab === 'records' ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'bg-[var(--bg-elevated)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <Table className="w-3.5 h-3.5" /> DNS Table
                  </button>
                  <button
                    type="button"
                    onClick={() => setDnsSubTab('raw')}
                    className={`px-3.5 py-1 text-xs font-bold rounded-md transition-all flex items-center gap-1.5 cursor-pointer ${
                      dnsSubTab === 'raw' ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'bg-[var(--bg-elevated)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <FileJson className="w-3.5 h-3.5" /> Raw JSON
                  </button>
                </div>
              </div>

              <div className="flex gap-3 shrink-0">
                <input
                  type="text"
                  value={dnsDomain}
                  onChange={e => setDnsDomain(e.target.value)}
                  placeholder="Domain name (e.g. google.com)"
                  className="flex-1 p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono"
                />
                <select
                  value={dnsRecordType}
                  onChange={e => setDnsRecordType(e.target.value)}
                  className="p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-bold"
                >
                  <option value="ALL">ALL Records</option>
                  <option value="A">A (IPv4)</option>
                  <option value="AAAA">AAAA (IPv6)</option>
                  <option value="CNAME">CNAME</option>
                  <option value="MX">MX (Mail)</option>
                  <option value="NS">NS (Name Server)</option>
                  <option value="TXT">TXT (Text)</option>
                </select>
                <button type="button" onClick={handleDnsLookup} className="px-4 text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer transition">
                  Lookup DNS
                </button>
              </div>

              <div className="flex-1 border border-[var(--border)] rounded-lg bg-[var(--bg-elevated)] overflow-hidden flex flex-col h-full min-h-0">
                {dnsSubTab === 'records' && Array.isArray(dnsRecordsList) ? (
                  <div className="flex-1 overflow-y-auto p-4">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-[var(--text-main)] font-bold">
                          <th className="p-3 w-32">Record Type</th>
                          <th className="p-3">Resolved Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dnsRecordsList.map((r: any, idx: number) => (
                          <tr key={idx} className="border-b border-[var(--border)] font-mono hover:bg-[var(--bg-elevated)]">
                            <td className="p-3">
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)]">
                                {r.type || 'A'}
                              </span>
                            </td>
                            <td className="p-3 text-[var(--text-main)] font-bold">{r.value || JSON.stringify(r)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <pre className="flex-1 p-4 text-xs font-mono text-[var(--text-main)] overflow-y-auto m-0">
                    {dnsResult ? JSON.stringify(dnsResult, null, 2) : 'Query results will appear here...'}
                  </pre>
                )}
              </div>
            </div>
          )}

          {/* Tool 8: 100% Pure Backend SQL Preview & Schema (With Real-time Table Auto Detection) */}
          {activeTab === 'sql' && (
            <div className="flex-1 flex flex-col space-y-3 w-full h-full min-h-0 overflow-hidden">
              {/* Top Toolbar matching templates/tools.html */}
              <div className="flex justify-between items-center gap-3 shrink-0 flex-wrap bg-[var(--bg-elevated)] p-2.5 px-4 rounded-lg border border-[var(--border)]">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider flex items-center gap-2">
                    <Database className="w-3.5 h-3.5 text-[var(--text-dim)]" /> SQL Preview & Schema
                  </span>
                  <select
                    value={sqlSelectedTable}
                    onChange={e => {
                      const t = e.target.value;
                      setSqlSelectedTable(t);
                      if (t) {
                        loadSQLSchema(t);
                      }
                    }}
                    className="p-1 px-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono font-bold"
                  >
                    <option value="">-- Select DB Table --</option>
                    {sqlTables.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  <button type="button" onClick={loadSQLTables} className="px-2.5 py-1 text-xs font-semibold rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer flex items-center gap-1.5">
                    <RefreshCw className="w-3 h-3" /> Refresh Tables
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => insertSqlPreset('update')} className="px-3 py-1 text-xs font-bold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-md text-[var(--text-main)]">UPDATE Demo</button>
                  <button type="button" onClick={() => insertSqlPreset('insert')} className="px-3 py-1 text-xs font-bold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-md text-[var(--text-main)]">INSERT Demo</button>
                  <button type="button" onClick={() => insertSqlPreset('delete')} className="px-3 py-1 text-xs font-bold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-md text-[var(--text-main)]">DELETE Demo</button>
                  <button type="button" onClick={() => insertSqlPreset('select')} className="px-3 py-1 text-xs font-bold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-md text-[var(--text-main)]">SELECT Demo</button>
                  <button type="button" onClick={handleSqlPreview} disabled={sqlLoading} className="px-4 py-1 text-xs font-bold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer transition-all flex items-center gap-1.5">
                    <Play className="w-3 h-3" /> {sqlLoading ? 'Executing...' : 'Preview Changes'}
                  </button>
                </div>
              </div>

              {/* Main Split Pane Layout */}
              <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-5 w-full h-full min-h-0 overflow-hidden">
                {/* Left Column: Query Editor + Real Schema Table */}
                <div className="flex flex-col h-full min-h-0 space-y-3">
                  {/* Query Editor with Live Table Extraction */}
                  <div className="flex-1 flex flex-col bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg p-4 min-h-0">
                    <div className="flex justify-between items-center shrink-0 mb-2">
                      <label className="text-[11px] font-bold text-[var(--text-main)] uppercase">SQL Query Editor</label>
                      <span className="text-[10px] text-[var(--text-dim)]">Shortcut: Ctrl + Enter to Preview</span>
                    </div>
                    <textarea
                      value={sqlQuery}
                      onChange={e => handleSqlQueryChange(e.target.value)}
                      className="flex-1 w-full h-full text-xs font-mono bg-transparent text-[var(--text-main)] focus:outline-none resize-none overflow-y-auto leading-relaxed"
                      placeholder="Paste or type SQL query..."
                    />
                  </div>

                  {/* Real Table Schema Panel */}
                  <div className="h-56 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg flex flex-col min-h-0 overflow-hidden shrink-0">
                    <div className="px-4 py-2 bg-[var(--bg-elevated)] border-b border-[var(--border)] flex justify-between items-center shrink-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-dim)]">
                        📋 Table Schema: <strong className="text-[var(--text-main)] font-mono">{sqlSelectedTable ? sqlSelectedTable.toUpperCase() : 'NONE SELECTED'}</strong>
                      </span>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2">
                      {sqlSchemaLoading ? (
                        <div className="p-4 text-xs text-[var(--text-dim)] text-center font-mono">Loading real schema from DB...</div>
                      ) : sqlSchemaFields.length === 0 ? (
                        <div className="p-4 text-xs text-[var(--text-dim)] text-center font-mono">Select a table or type a SQL query to auto-inspect schema.</div>
                      ) : (
                        <table className="w-full text-left border-collapse text-[11px] font-mono">
                          <thead>
                            <tr className="border-b border-[var(--border)] text-[var(--text-main)] font-bold">
                              <th className="p-2">Field</th>
                              <th className="p-2">Type</th>
                              <th className="p-2 text-center">Null</th>
                              <th className="p-2 text-center">Key</th>
                              <th className="p-2">Default</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sqlSchemaFields.map((f: any, idx: number) => {
                              const isPK = f.key === 'PRI';
                              return (
                                <tr key={idx} className="border-b border-[var(--border)] hover:bg-[var(--bg-elevated)]">
                                  <td className={`p-2 font-bold ${isPK ? 'text-amber-400' : 'text-[var(--text-main)]'}`}>{f.field}</td>
                                  <td className="p-2 text-[var(--text-main)]">{f.type}</td>
                                  <td className="p-2 text-center text-[var(--text-dim)]">{f.null}</td>
                                  <td className="p-2 text-center">
                                    {isPK ? <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">PRI</span> : f.key}
                                  </td>
                                  <td className="p-2 text-[var(--text-dim)]">{f.default !== null && f.default !== undefined ? String(f.default) : <em>NULL</em>}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column: Status Banner + Real Go Backend Results Render */}
                <div className="flex flex-col h-full min-h-0 space-y-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg p-4 overflow-hidden">
                  {/* Status Banner */}
                  <div className="p-3 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md space-y-1 shrink-0">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded text-[10px] font-bold bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] uppercase">
                          {sqlResultData?.operation || 'DRY-RUN'}
                        </span>
                        <span className="text-xs font-bold text-[var(--text-main)] font-mono">
                          Target Table: <strong className="text-[var(--text-main)]">'{sqlResultData?.table || sqlSelectedTable || 'N/A'}'</strong>
                        </span>
                        {sqlResultData?.table_engine && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-main)] font-mono">{sqlResultData.table_engine}</span>
                        )}
                      </div>
                      <div className="flex gap-4 text-xs font-mono">
                        <span>Affected: <strong className="text-[var(--text-main)]">{sqlResultData?.rows_affected ?? 0} rows</strong></span>
                        <span>Time: <strong className="text-[var(--text-main)]">{sqlResultData?.time_ms ?? 0} ms</strong></span>
                      </div>
                    </div>
                    <div className="text-[10px] text-[var(--text-dim)] flex items-center gap-1.5">
                      <Shield className="w-3 h-3 shrink-0" />
                      <span>Read-Only Simulation: <strong className="text-[var(--text-main)]">Zero DB modification risk</strong>.</span>
                    </div>
                  </div>

                  {/* Error display */}
                  {sqlError && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-md text-rose-400 text-xs font-mono shrink-0 flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>SQL Execution Error: {sqlError}</span>
                    </div>
                  )}

                  {/* Results Container */}
                  <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    {sqlLoading ? (
                      <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-dim)]">
                        Executing dry-run transaction...
                      </div>
                    ) : sqlResultData?.operation === 'SELECT' ? (
                      <div className="flex-1 overflow-y-auto border border-[var(--border)] rounded-md">
                        <table className="w-full text-left border-collapse text-[11px] font-mono">
                          <thead>
                            <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-main)] font-bold">
                              {(sqlResultData.columns || []).map((col: string, idx: number) => (
                                <th key={idx} className="p-2.5">{col}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {(sqlResultData.select_rows || []).map((row: any, rIdx: number) => (
                              <tr key={rIdx} className="border-b border-[var(--border)] hover:bg-[var(--bg-elevated)] text-[var(--text-dim)]">
                                {(sqlResultData.columns || []).map((col: string, cIdx: number) => (
                                  <td key={cIdx} className="p-2.5">{row[col] !== undefined ? String(row[col]) : 'NULL'}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : sqlResultData?.diff && sqlResultData.diff.length > 0 ? (
                      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                        <div className="text-xs font-bold text-[var(--text-main)] mb-2 shrink-0 flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[var(--text-main)]" />
                          <span>{sqlResultData.operation} Preview Diff — {sqlResultData.diff.length} row(s)</span>
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-3">
                          {sqlResultData.diff.map((d: any, idx: number) => {
                            const allKeys = Array.from(new Set([...Object.keys(d.before || {}), ...Object.keys(d.after || {})]));
                            return (
                              <div key={idx} className="border border-[var(--border)] rounded-md p-3 bg-[var(--bg-elevated)] font-mono text-[11px] space-y-2">
                                <div className="font-bold text-[var(--text-dim)] border-b border-[var(--border)] pb-1">Row #{idx + 1}</div>
                                <table className="w-full text-left border-collapse">
                                  <thead>
                                    <tr className="border-b border-[var(--border)] text-[var(--text-dim)] font-bold">
                                      <th className="p-2 w-1/3">Column</th>
                                      <th className="p-2 w-1/3 text-rose-400">BEFORE</th>
                                      <th className="p-2 w-1/3 text-[var(--text-main)]">AFTER</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {allKeys.map((k, kIdx) => {
                                      const isChanged = d.changed && d.changed[k];
                                      const bVal = d.before ? d.before[k] : undefined;
                                      const aVal = d.after ? d.after[k] : undefined;
                                      const bStr = bVal !== undefined ? String(bVal) : '';
                                      const aStr = aVal !== undefined ? String(aVal) : '';
                                      return (
                                        <tr
                                          key={kIdx}
                                          className={`border-b border-[var(--border)] hover:bg-[var(--bg-elevated)] ${
                                            isChanged ? 'bg-amber-500/15 font-bold text-amber-300' : 'text-[var(--text-dim)]'
                                          }`}
                                        >
                                          <td className="p-2 font-bold">{k}</td>
                                          <td className="p-2 break-all">{bStr}</td>
                                          <td className="p-2 break-all">{aStr}</td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-[var(--text-dim)] text-xs text-center p-6 space-y-2">
                        <Database className="w-7 h-7 text-[var(--text-muted)]" />
                        <div>Select a table or type a SQL query and click <strong>Preview Changes</strong>.</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tool 9: KV to JSON */}
          {activeTab === 'kv' && (
            <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden">
              <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider shrink-0">KV Log Sequence to JSON Parser</h2>
              <input
                type="text"
                value={kvInput}
                onChange={e => setKvInput(e.target.value)}
                className="w-full p-3.5 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] shrink-0"
              />
              <button type="button" onClick={convertKvToJson} className="px-4 py-1.5 text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer shrink-0 self-start transition">
                Parse to JSON
              </button>
              <pre className="flex-1 p-4 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] overflow-y-auto m-0">{kvOutput}</pre>
            </div>
          )}

          {/* Tool 10: Text Diff */}
          {activeTab === 'diff' && (
            <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3">
                  <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider shrink-0">Text Diff Compare</h2>
                  <div className="flex items-center gap-1.5 text-[11px] bg-[var(--bg-elevated)] border border-[var(--border)] px-2 py-0.5 rounded-full">
                    <span className="text-[var(--text-main)] font-mono font-semibold">+{diffStats.added}</span>
                    <span className="text-[var(--text-dim)]">|</span>
                    <span className="text-rose-400 font-mono font-semibold">-{diffStats.removed}</span>
                    <span className="text-[var(--text-dim)]">|</span>
                    <span className="text-[var(--text-dim)] font-mono">{diffStats.unchanged} unchanged</span>
                  </div>
                </div>

                {/* Whitespace options & Actions */}
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md p-0.5 text-xs">
                    <span className="px-2 text-[10px] font-bold text-[var(--text-dim)] uppercase">Khoảng trắng:</span>
                    <button
                      type="button"
                      onClick={() => setIgnoreWhitespace('none')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        ignoreWhitespace === 'none'
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] font-semibold'
                          : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                      }`}
                      title="Khớp chính xác (Standard diff)"
                    >
                      Khớp chính xác
                    </button>
                    <button
                      type="button"
                      onClick={() => setIgnoreWhitespace('trim')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        ignoreWhitespace === 'trim'
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] font-semibold'
                          : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                      }`}
                      title="Bỏ qua khoảng trắng đầu và cuối dòng (Trim)"
                    >
                      Bỏ qua Trim
                    </button>
                    <button
                      type="button"
                      onClick={() => setIgnoreWhitespace('all')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        ignoreWhitespace === 'all'
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)] font-semibold'
                          : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                      }`}
                      title="Bỏ qua tất cả khoảng trắng trong dòng (Ignore all whitespace)"
                    >
                      Bỏ qua tất cả
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const temp = diffLeft;
                      setDiffLeft(diffRight);
                      setDiffRight(temp);
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] rounded-md text-[var(--text-main)] transition-all flex items-center gap-1.5 cursor-pointer"
                    title="Đảo ngược Original và Modified"
                  >
                    <RefreshCw className="w-3 h-3 text-[var(--text-main)]" />
                    Đảo vị trí
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDiffLeft('');
                      setDiffRight('');
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-[var(--bg-elevated)] hover:bg-rose-500/10 border border-[var(--border)] hover:border-rose-500/30 rounded-md text-[var(--text-dim)] hover:text-rose-400 transition-all cursor-pointer"
                    title="Xóa nội dung cả 2 bên"
                  >
                    Xóa tất cả
                  </button>
                </div>
              </div>

              {/* Compact Input Textareas at Top */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 w-full shrink-0">
                <div>
                  <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block mb-1">ORIGINAL</label>
                  <textarea
                    value={diffLeft}
                    onChange={e => setDiffLeft(e.target.value)}
                    rows={4}
                    className="w-full p-3 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] resize-none"
                    placeholder="Original text..."
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[var(--text-dim)] uppercase block mb-1">MODIFIED</label>
                  <textarea
                    value={diffRight}
                    onChange={e => setDiffRight(e.target.value)}
                    rows={4}
                    className="w-full p-3 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] resize-none"
                    placeholder="Modified text..."
                  />
                </div>
              </div>

              {/* Calculated Line Diff takes ALL remaining Viewport Height */}
              <div className="flex-1 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg p-4 font-mono text-xs flex flex-col h-full min-h-0 overflow-hidden">
                <div className="flex justify-between items-center mb-2 shrink-0">
                  <div className="text-[10px] font-bold text-[var(--text-dim)] uppercase tracking-wider">
                    CALCULATED LINE DIFF {ignoreWhitespace !== 'none' && (
                      <span className="text-[var(--text-main)] font-normal">
                        ({ignoreWhitespace === 'trim' ? 'Ignoring Leading/Trailing Whitespace' : 'Ignoring All Whitespace'})
                      </span>
                    )}:
                  </div>
                  {diffRows.length > 0 && (
                    <div className="text-[10px] text-[#64748b]">
                      Showing {diffRows.length} line(s)
                    </div>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto space-y-1 pr-1 select-text">
                  {diffRows.length === 0 ? (
                    <div className="text-center py-8 text-[#64748b] italic">
                      No text to compare. Paste original & modified text above.
                    </div>
                  ) : (
                    diffRows.map((r, idx) => (
                      <div
                        key={idx}
                        className={`flex items-start px-3 py-1 rounded text-xs leading-relaxed font-mono ${
                          r.type === 'added' ? 'bg-[var(--bg-elevated)] text-[var(--text-main)] border-l-2 border-[var(--border-strong)]' :
                          r.type === 'removed' ? 'bg-rose-500/20 text-rose-400 border-l-2 border-rose-500' :
                          'text-[var(--text-dim)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        <div className="w-16 shrink-0 flex items-center justify-between pr-3 select-none text-[10px] font-mono text-[#64748b] border-r border-[var(--border)] mr-3">
                          <span className="w-7 text-right">{r.leftNum ?? ''}</span>
                          <span className="w-7 text-right">{r.rightNum ?? ''}</span>
                        </div>
                        <div className="flex-1 whitespace-pre-wrap break-all">
                          {r.text}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tool 11: Time Converter */}
          {activeTab === 'time' && (
            <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden">
              <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider shrink-0">Epoch Timestamp & Time Converter</h2>
              <div className="flex gap-3 shrink-0">
                <input
                  type="text"
                  value={epochInput}
                  onChange={e => setEpochInput(e.target.value)}
                  className="flex-1 p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono"
                />
                <button type="button" onClick={() => setEpochInput(Math.floor(Date.now() / 1000).toString())} className="px-3.5 text-xs font-semibold bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-main)] rounded-md cursor-pointer transition">
                  Set Now
                </button>
                <button type="button" onClick={convertTime} className="px-4 text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer transition">
                  Convert Timestamp
                </button>
              </div>
              <pre className="flex-1 p-4 text-xs font-mono bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg text-[var(--text-main)] leading-relaxed overflow-y-auto m-0">{convertedTime || 'Converted output...'}</pre>
            </div>
          )}

          {/* Tool 12: QR Code */}
          {activeTab === 'qr' && (
            <div className="flex-1 flex flex-col space-y-4 text-center p-8 bg-[var(--bg-elevated)] rounded-lg border border-[var(--border)] max-w-xl mx-auto my-6 overflow-y-auto">
              <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider mb-2 shrink-0">QR Code Generator</h2>
              <input
                type="text"
                value={qrText}
                onChange={e => setQrText(e.target.value)}
                className="w-full p-3.5 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] mb-4 text-center shrink-0"
              />
              <div className="flex justify-center">
                <img src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(qrText)}`} alt="QR Code" className="p-3 bg-white rounded-lg " />
              </div>
            </div>
          )}

          {/* Tool 13: WebSocket Client */}
          {activeTab === 'ws' && (
            <div className="flex-1 flex flex-col space-y-4 w-full h-full min-h-0 overflow-hidden">
              <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider shrink-0">WebSocket Real-time Client Tester</h2>
              <div className="flex gap-3 shrink-0">
                <input
                  type="text"
                  value={wsUrl}
                  onChange={e => setWsUrl(e.target.value)}
                  className="flex-1 p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono"
                  placeholder="ws://localhost:8080/ws"
                />
                <button
                  type="button"
                  onClick={toggleWs}
                  className={`px-4 text-xs font-semibold rounded-md cursor-pointer transition ${
                    wsConnected ? 'bg-rose-600 hover:bg-rose-500 text-white' : 'bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)]'
                  }`}
                >
                  {wsConnected ? 'Disconnect' : 'Connect'}
                </button>
              </div>

              {wsConnected && (
                <div className="flex gap-3 shrink-0">
                  <input
                    type="text"
                    value={wsSendMsg}
                    onChange={e => setWsSendMsg(e.target.value)}
                    className="flex-1 p-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono"
                  />
                  <button type="button" onClick={sendWsMsg} className="px-4 text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer flex items-center gap-1.5 transition">
                    <Send className="w-3.5 h-3.5" /> Send Frame
                  </button>
                </div>
              )}

              <div className="flex-1 p-4 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-lg font-mono text-xs overflow-y-auto space-y-1.5 m-0">
                <div className="text-[10px] font-bold text-[var(--text-dim)] uppercase mb-2">Live Socket Frames Stream:</div>
                {wsLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className={`px-3 py-1 rounded text-[11px] ${
                      log.startsWith('[Sent]') ? 'text-[var(--text-dim)] bg-[var(--bg-elevated)]' :
                      log.startsWith('[Received]') ? 'text-[var(--text-main)] bg-[var(--bg-elevated)]' :
                      log.startsWith('[Error]') ? 'text-rose-400 bg-rose-500/10' :
                      'text-[var(--text-dim)] bg-[var(--bg-elevated)]'
                    }`}
                  >
                    {log}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tool 14: Android Wireless Debugging & Scrcpy */}
          {activeTab === 'android' && <AndroidTool />}

          {/* Tool 15: ENV Formatter & Validator */}
          {activeTab === 'env' && <EnvFormatterTool />}
        </main>
      </div>
    </div>
  );
};
