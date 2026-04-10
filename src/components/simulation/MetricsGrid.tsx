import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Clock, RotateCcw, ShieldAlert, Timer, X, HelpCircle } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { DeploymentState, RiskScore, formatSimTime } from '../../hooks/useDeployment'

interface MetricsBarProps {
  state: DeploymentState
}

type CardKey = 'elapsed' | 'downtime' | 'rollback' | 'risk'

const CARD_DOCS: Record<CardKey, { title: string; body: string }> = {
  elapsed: {
    title: 'Elapsed Time',
    body: 'Total simulated time elapsed since the deploy started. Shown as a time-lapse \u2014 each real second represents ~1 minute of actual deploy time. This gives a realistic sense of how long each strategy takes in production.',
  },
  downtime: {
    title: 'Downtime',
    body: 'Total simulated service unavailability during deployment. Recreate strategy incurs full downtime as the old version is terminated before the new one starts. Rolling, Blue-Green, and Canary achieve zero downtime.',
  },
  rollback: {
    title: 'Rollback Time',
    body: 'Estimated time to revert to the previous version. Blue-Green: instant (~15s, switch back). Canary: near-instant (~10s, drop canary traffic). Rolling: slow (must re-roll updated nodes). Recreate: full redeploy (~5 min).',
  },
  risk: {
    title: 'Risk Score',
    body: 'Blast radius if the deployment introduces a defect. LOW: minimal user impact. MEDIUM: partial impact (rolling mid-rollout, canary at moderate %). HIGH: full user impact (recreate during deploy, canary at high %).',
  },
}

function InfoModal({ cardKey, onClose }: { cardKey: CardKey; onClose: () => void }) {
  const doc = CARD_DOCS[cardKey]

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
    >
      <motion.div
        className="relative w-full max-w-sm bg-slate-950/95 backdrop-blur-xl border border-white/10 shadow-2xl shadow-black/50 p-5 rounded-xl"
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.92, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
        onClick={e => e.stopPropagation()}
      >
        <button
          className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/10 transition-colors"
          onClick={onClose}
        >
          <X className="w-4 h-4" />
        </button>
        <h2 className="text-sky-400 font-bold uppercase tracking-widest mb-3 pr-8 text-[11px]">{doc.title}</h2>
        <p className="text-slate-400 text-[11px] leading-relaxed">{doc.body}</p>
      </motion.div>
    </motion.div>
  )
}

function riskColor(risk: RiskScore): string {
  switch (risk) {
    case 'LOW': return '#22c55e'
    case 'MEDIUM': return '#f59e0b'
    case 'HIGH': return '#ef4444'
  }
}

export default function MetricsBar({ state }: MetricsBarProps) {
  const [activeCard, setActiveCard] = useState<CardKey | null>(null)
  const { downtimeSimSeconds, rollbackTimeEstimate, riskScore, phase, strategy, simulatedElapsed } = state

  const isActive = phase !== 'IDLE' && phase !== 'COMPLETE'
  const showDowntime = strategy === 'recreate' && (isActive || (phase === 'COMPLETE' && downtimeSimSeconds > 0))
  const downtimeDisplay = showDowntime ? formatSimTime(downtimeSimSeconds) : '0'
  const rollbackDisplay = rollbackTimeEstimate > 0 ? formatSimTime(rollbackTimeEstimate) : '\u2014'
  const elapsedDisplay = simulatedElapsed > 0 ? formatSimTime(simulatedElapsed) : '\u2014'

  const metrics: { key: CardKey; icon: typeof Clock; label: string; value: string; color: string }[] = [
    {
      key: 'elapsed',
      icon: Timer,
      label: 'Elapsed',
      value: elapsedDisplay,
      color: isActive ? '#38bdf8' : '#64748b',
    },
    {
      key: 'downtime',
      icon: Clock,
      label: 'Downtime',
      value: downtimeDisplay,
      color: downtimeSimSeconds > 0 ? '#ef4444' : '#22c55e',
    },
    {
      key: 'rollback',
      icon: RotateCcw,
      label: 'Rollback',
      value: rollbackDisplay,
      color: '#a78bfa',
    },
    {
      key: 'risk',
      icon: ShieldAlert,
      label: 'Risk',
      value: riskScore,
      color: riskColor(riskScore),
    },
  ]

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {activeCard && <InfoModal cardKey={activeCard} onClose={() => setActiveCard(null)} />}
        </AnimatePresence>,
        document.body
      )}
      <div className="flex items-center gap-1.5 flex-wrap">
        {metrics.map(({ key, icon: Icon, label, value, color }) => (
          <button
            key={key}
            onClick={() => setActiveCard(key)}
            className="flex items-center gap-1.5 px-2 py-1 rounded-md border transition-colors hover:bg-white/5 cursor-help"
            style={{
              borderColor: `${color}44`,
              background: `${color}0d`,
            }}
          >
            <Icon className="w-3 h-3" style={{ color }} />
            <span className="text-[7.5px] font-bold tracking-wider uppercase hidden sm:inline" style={{ color }}>
              {label}
            </span>
            <span className="text-[11px] font-bold tabular-nums text-white">{value}</span>
            <HelpCircle className="w-2.5 h-2.5 opacity-40 hover:opacity-100 transition-opacity" style={{ color }} />
          </button>
        ))}
      </div>
    </>
  )
}
