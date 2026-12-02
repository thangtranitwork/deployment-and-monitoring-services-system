import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  EnvDiagnostic,
  formatAndValidateEnv,
} from '@/utils/envFormatter';

const SAMPLE_ENV = `APP_ENV=development
PORT=:8080
DB_USER=example_user
DB_PASSWORD=example_pass!@#
FTP_PASSWORD=demo)#pass123
API_TOKEN=100|example_token_value
JWT_SECRET=ZXhhbXBsZV9zZWNyZXRfa2V5XzEyMzQ1Njc4OTA=
X-EXAMPLE-KEY=123456
`;

export const EnvFormatterTool: React.FC = () => {
  const [rawInput, setRawInput] = useState<string>(SAMPLE_ENV);
  const [copied, setCopied] = useState<boolean>(false);
  const [filterSeverity, setFilterSeverity] = useState<'all' | 'error' | 'warning'>('all');

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const result = useMemo(
    () =>
      formatAndValidateEnv(rawInput, {
        quoteMode: 'auto',
        sortKeys: true,
        stripEmptyLines: true,
        fixInvalidKeys: true,
      }),
    [rawInput]
  );

  const filteredDiagnostics = useMemo(() => {
    if (filterSeverity === 'all') return result.diagnostics;
    return result.diagnostics.filter(d => d.severity === filterSeverity);
  }, [result.diagnostics, filterSeverity]);

  const handleCopy = () => {
    navigator.clipboard.writeText(result.formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([result.formatted], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '.env';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawInput(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const jumpToLine = (lineNumber: number) => {
    const el = inputRef.current;
    if (!el) return;
    const lines = rawInput.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(lineNumber - 1, lines.length); i++) {
      offset += lines[i].length + 1;
    }
    const lineLen = lines[lineNumber - 1]?.length ?? 0;
    el.focus();
    el.setSelectionRange(offset, offset + lineLen);
  };

  const renderDiagnosticRow = (d: EnvDiagnostic, idx: number) => {
    const isError = d.severity === 'error';
    return (
      <button
        key={`${d.line}-${d.code}-${idx}`}
        type="button"
        onClick={() => jumpToLine(d.line)}
        className={`w-full text-left px-3 py-1.5 rounded border text-xs font-mono flex items-start gap-2.5 transition cursor-pointer ${
          isError
            ? 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/15'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/15'
        }`}
      >
        {isError ? (
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
        ) : (
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
        )}
        <span className="shrink-0 font-bold opacity-80">L{d.line}</span>
        <span className="flex-1 break-all">{d.message}</span>
      </button>
    );
  };

  return (
    <div className="flex-1 flex flex-col space-y-3 w-full h-full min-h-0 overflow-hidden">
      {/* Header & Controls */}
      <div className="flex flex-wrap justify-between items-center gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <h2 className="text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">
            ENV Formatter & Validator
          </h2>
          {result.stats.errorCount === 0 ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 className="w-3 h-3" /> Valid
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono bg-rose-500/15 text-rose-400 border border-rose-500/30">
              <AlertCircle className="w-3 h-3" /> {result.stats.errorCount} Error
            </span>
          )}
          {result.stats.warningCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <AlertTriangle className="w-3 h-3" /> {result.stats.warningCount} Warn
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".env,text/plain,*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-1.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] border border-[var(--border)] rounded-md cursor-pointer transition"
            title="Load .env file"
            aria-label="Load .env file"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!result.formatted}
            className="p-1.5 bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] border border-[var(--border)] rounded-md cursor-pointer transition disabled:opacity-40"
            title="Download .env"
            aria-label="Download .env"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            disabled={!result.formatted}
            className="p-1.5 bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] rounded-md cursor-pointer transition disabled:opacity-40"
            title={copied ? 'Copied' : 'Copy formatted output'}
            aria-label="Copy formatted output"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setRawInput('')}
            className="p-1.5 bg-[var(--bg-elevated)] hover:bg-rose-500/20 text-[var(--text-dim)] hover:text-rose-300 border border-[var(--border)] rounded-md cursor-pointer transition"
            title="Clear input"
            aria-label="Clear input"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Split Editor */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 min-h-0 overflow-hidden">
        <div className="flex flex-col min-h-0">
          <div className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase mb-1.5 flex justify-between">
            <span>Raw .env Input</span>
            <span>{result.stats.totalLines} lines</span>
          </div>
          <textarea
            ref={inputRef}
            value={rawInput}
            onChange={e => setRawInput(e.target.value)}
            spellCheck={false}
            className="flex-1 w-full p-4 text-xs font-mono bg-[var(--bg-card)] border border-[var(--border)] rounded-md text-[var(--text-main)] focus:outline-none focus:border-[var(--border-strong)] leading-relaxed resize-none overflow-y-auto custom-scrollbar"
            placeholder="Paste .env content here..."
          />
        </div>

        <div className="flex flex-col min-h-0">
          <div className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase mb-1.5 flex justify-between">
            <span>Formatted Output</span>
            <span>
              {result.stats.totalKeys} keys · {result.stats.quotedCount} auto-quoted
            </span>
          </div>
          <pre className="flex-1 w-full p-4 text-xs font-mono bg-[var(--bg-card)] border border-[var(--border)] rounded-md text-[var(--text-main)] leading-relaxed overflow-auto custom-scrollbar whitespace-pre">
            {result.formatted || (
              <span className="text-[var(--text-muted)]">Formatted output will appear here...</span>
            )}
          </pre>
        </div>
      </div>

      {/* Real-time Diagnostics Panel */}
      <div className="h-44 shrink-0 flex flex-col bg-[var(--bg-card)] border border-[var(--border)] rounded-md overflow-hidden">
        <div className="px-3 py-1.5 border-b border-[var(--border)] bg-[var(--bg-elevated)] flex items-center justify-between shrink-0">
          <span className="text-[10px] font-mono font-bold text-[var(--text-dim)] uppercase tracking-wider">
            Validation Diagnostics
          </span>
          <div className="flex items-center gap-1.5">
            {(['all', 'error', 'warning'] as const).map(level => (
              <button
                key={level}
                type="button"
                onClick={() => setFilterSeverity(level)}
                className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded cursor-pointer transition ${
                  filterSeverity === level
                    ? 'bg-[var(--bg-active)] text-[var(--text-main)] font-bold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 p-2.5 space-y-1.5 overflow-y-auto custom-scrollbar">
          {filteredDiagnostics.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs font-mono text-emerald-400 gap-2">
              <CheckCircle2 className="w-4 h-4" />
              No issues detected. Safe for godotenv and POSIX shell.
            </div>
          ) : (
            filteredDiagnostics.map(renderDiagnosticRow)
          )}
        </div>
      </div>
    </div>
  );
};
