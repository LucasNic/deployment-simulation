import { useState, useRef, useEffect } from 'react'
import { Trash2 } from 'lucide-react'
import { LogEntry } from '../../hooks/useDeployment'

interface TerminalLogsProps {
  logs: LogEntry[]
  onClear?: () => void
}

const getLogStyle = (message: string): { color: string; prefix: string } => {
  if (message.includes('[METRICS'))
    return { color: '#94a3b8', prefix: '\u25c7' }
  if (message.includes('[ROLLBACK]'))
    return { color: '#ef4444', prefix: '!' }
  if (message.includes('[DEPLOY \u00b7 RECREATE]'))
    return { color: '#ef4444', prefix: '\u2716' }
  if (message.includes('[DEPLOY \u00b7 ROLLING]'))
    return { color: '#f59e0b', prefix: '\u25b3' }
  if (message.includes('[DEPLOY \u00b7 BLUE-GREEN]'))
    return { color: '#3b82f6', prefix: '\u25cf' }
  if (message.includes('[DEPLOY \u00b7 CANARY]'))
    return { color: '#F6821F', prefix: '\u25cf' }
  if (message.includes('[STRATEGY]'))
    return { color: '#a78bfa', prefix: '~' }
  if (message.includes('[WARN]'))
    return { color: '#f59e0b', prefix: '\u25b3' }
  if (message.includes('[SYSTEM]'))
    return { color: '#22d3ee', prefix: '\u25cf' }
  if (message.includes('[ERROR]'))
    return { color: '#ef4444', prefix: '\u2716' }
  return { color: '#4ade80', prefix: '\u203a' }
}

export default function TerminalLogs({ logs, onClear }: TerminalLogsProps) {
  const [autoScroll, setAutoScroll] = useState(true)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (autoScroll && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight
    }
  }, [logs, autoScroll])

  const formatTime = (date: Date) =>
    date.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })

  return (
    <div className="h-full flex flex-col" style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/5">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-cyan-400" style={{ boxShadow: '0 0 6px #22d3ee' }} />
          <span className="text-[9px] font-semibold tracking-[0.2em] text-cyan-400 uppercase">Telemetry</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setAutoScroll(v => !v)}
            className="px-1.5 py-0.5 rounded border text-[8px] font-bold tracking-wider uppercase transition-colors"
            style={{
              borderColor: autoScroll ? 'rgba(34,211,238,0.35)' : 'rgba(255,255,255,0.08)',
              color: autoScroll ? '#22d3ee' : '#475569',
              background: autoScroll ? 'rgba(34,211,238,0.08)' : 'transparent',
            }}
            title={autoScroll ? 'Auto-scroll ON' : 'Auto-scroll OFF'}
          >
            AUTO
          </button>
          {onClear && (
            <button
              onClick={onClear}
              className="p-1 rounded border border-red-900/30 hover:border-red-500/40 text-red-700 hover:text-red-400 transition-colors"
              title="Clear (reset)"
            >
              <Trash2 className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>

      {/* Log stream */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto px-3 py-2 text-[9px] leading-snug"
        style={{ background: 'rgba(0,0,0,0.25)', minHeight: 0 }}
      >
        {logs.length === 0 ? (
          <div className="text-gray-700 italic">Waiting for events...</div>
        ) : (
          logs.map(log => {
            const style = getLogStyle(log.message)
            const clean = log.message
              .replace(/\[DEPLOY \u00b7 \w+(-\w+)?\] /, '')
              .replace('[ROLLBACK] ', '')
              .replace('[STRATEGY] ', '')
              .replace('[METRICS] ', '')
              .replace('[WARN] ', '')
              .replace('[SYSTEM] ', '')
              .replace('[ERROR] ', '')
            return (
              <div key={log.id} className="flex items-start gap-1 py-0.5">
                <span className="text-gray-700 flex-shrink-0 tabular-nums">{formatTime(log.timestamp)}</span>
                <span className="flex-shrink-0 w-2 text-center" style={{ color: style.color }}>{style.prefix}</span>
                <span className="break-all" style={{ color: style.color }}>{clean}</span>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
