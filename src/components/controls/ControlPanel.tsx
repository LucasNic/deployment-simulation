import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Rocket, RotateCcw, RefreshCw, ArrowRightLeft, HelpCircle, X, ToggleLeft, ToggleRight } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { DeployStrategy, DeploymentState, formatSimTime } from '../../hooks/useDeployment'

interface CommandPanelProps {
  state: DeploymentState
  onSetStrategy: (s: DeployStrategy) => void
  onSetBatchSize: (n: number) => void
  onSetCanaryTarget: (n: number) => void
  onSetAutoPromote: (v: boolean) => void
  onSetBgAutoPromote: (v: boolean) => void
  onDeploy: () => void
  onSwitchTraffic: () => void
  onRollback: () => void
  onReset: () => void
}

const STRATEGY_COLORS: Record<DeployStrategy, string> = {
  recreate: '#ef4444',
  rolling: '#f59e0b',
  'blue-green': '#3b82f6',
  canary: '#F6821F',
}

const STRATEGIES: { key: DeployStrategy; label: string; short: string }[] = [
  { key: 'recreate', label: 'Recreate', short: 'Full downtime, simple' },
  { key: 'rolling', label: 'Rolling', short: 'Zero downtime, incremental' },
  { key: 'blue-green', label: 'Blue-Green', short: 'Instant rollback' },
  { key: 'canary', label: 'Canary', short: 'Progressive traffic shift' },
]

const STRATEGY_DOCS: Record<DeployStrategy, { title: string; mechanics: string; reality: string; tradeoff: string }> = {
  recreate: {
    title: 'Recreate (Big Bang)',
    mechanics: 'Entire current version is terminated before the new version is deployed. Full downtime window during the transition.',
    reality: 'Simplest pipeline \u2014 no traffic splitting. Rollback requires a full redeploy of the previous version.',
    tradeoff: '100% downtime during deploy. Zero infrastructure overhead.',
  },
  rolling: {
    title: 'Rolling Update',
    mechanics: 'Instances are updated incrementally, one batch at a time. Old and new versions coexist temporarily.',
    reality: 'No full downtime. Rollback is slow \u2014 requires re-rolling all updated instances.',
    tradeoff: 'Zero downtime. Slow rollback. Mixed version state during rollout.',
  },
  'blue-green': {
    title: 'Blue-Green Deployment',
    mechanics: 'Two identical environments. New version deployed to Green, validated, then traffic switches instantly.',
    reality: 'Instant rollback \u2014 switch back to Blue. Requires 2x infrastructure during deploy.',
    tradeoff: 'Zero downtime. Instant rollback (~15s). Clean version separation.',
  },
  canary: {
    title: 'Canary Deployment',
    mechanics: 'New version receives a small % of live traffic. Metrics observed in real-time. Gradually increased if healthy.',
    reality: 'Lowest blast radius. Requires traffic splitting and real-time metric comparison.',
    tradeoff: 'Lowest risk. Slowest full rollout. Near-instant rollback.',
  },
}

function HelpModal({ docKey, onClose }: { docKey: DeployStrategy; onClose: () => void }) {
  const doc = STRATEGY_DOCS[docKey]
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
        <button className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/10 transition-colors" onClick={onClose}>
          <X className="w-4 h-4" />
        </button>
        <h2 className="text-sky-400 font-bold uppercase tracking-widest mb-3 pr-8 text-[11px]">{doc.title}</h2>
        <div className="text-slate-400 text-[11px] leading-relaxed space-y-3">
          <div>
            <span className="text-slate-200 font-semibold block text-[9px] uppercase tracking-widest mb-1">Mechanics</span>
            <p>{doc.mechanics}</p>
          </div>
          <div>
            <span className="text-slate-200 font-semibold block text-[9px] uppercase tracking-widest mb-1">Reality</span>
            <p>{doc.reality}</p>
          </div>
          <div>
            <span className="text-slate-200 font-semibold block text-[9px] uppercase tracking-widest mb-1">Trade-off</span>
            <p>{doc.tradeoff}</p>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}

function DeployProgress({ progress, label, simTime }: { progress: number; label: string; simTime: string }) {
  const blocks = 20
  const lit = Math.floor((progress / 100) * blocks)
  const done = progress >= 100
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[8px] font-bold tracking-wider uppercase" style={{ color: done ? '#22c55e' : '#38bdf8' }}>
          {done ? 'COMPLETE' : label}
        </span>
        <span className="text-[10px] font-bold tabular-nums" style={{ color: done ? '#22c55e' : '#fbbf24' }}>
          {simTime}
        </span>
      </div>
      <div className="flex gap-[2px] mb-1">
        {Array.from({ length: blocks }).map((_, i) => (
          <div
            key={i}
            className="flex-1 h-2 rounded-[2px] transition-all duration-150"
            style={{
              background: i < lit ? (done ? '#22c55e' : '#0ea5e9') : 'rgba(255,255,255,0.04)',
              boxShadow: i < lit ? `0 0 4px ${done ? '#22c55eaa' : '#0ea5e9aa'}` : 'none',
            }}
          />
        ))}
      </div>
    </div>
  )
}

export default function CommandPanel({
  state, onSetStrategy, onSetBatchSize,
  onSetCanaryTarget, onSetAutoPromote, onSetBgAutoPromote, onDeploy, onSwitchTraffic, onRollback, onReset,
}: CommandPanelProps) {
  const [helpModal, setHelpModal] = useState<DeployStrategy | null>(null)

  const { strategy, phase, batchSize, canaryPercent, targetCanaryPercent, autoPromote, bgAutoPromote, currentVersion, newVersion, simulatedElapsed } = state
  const strategyColor = STRATEGY_COLORS[strategy]
  const isDeploying = phase !== 'IDLE' && phase !== 'COMPLETE'

  const phaseBadgeLabel = state.isRollback
    ? `ROLLBACK \u00b7 ${phase === 'COMPLETE' ? 'DONE' : phase.replace(/_/g, ' ')}`
    : phase === 'IDLE' ? 'READY' : phase === 'COMPLETE' ? 'DONE' : phase === 'BUILDING' ? 'BUILDING' : phase === 'ROLLING_BACK' ? 'ROLLBACK' : phase.replace(/_/g, ' ')
  const phaseBadgeColor = state.isRollback ? '#ef4444'
    : phase === 'IDLE' ? '#64748b' : phase === 'COMPLETE' ? '#22c55e' : phase === 'BUILDING' ? '#38bdf8' : phase === 'ROLLING_BACK' ? '#ef4444' : strategyColor

  let deployProgress = 0
  let deployLabel = ''
  if (phase === 'ROLLING_BACK') {
    deployProgress = state.deployProgress
    const rollbackLabels: Record<DeployStrategy, string> = {
      recreate: `Redeploying ${currentVersion}`,
      rolling: `Re-rolling to ${currentVersion}`,
      'blue-green': `Switching back to Blue`,
      canary: `Removing canary pod`,
    }
    deployLabel = rollbackLabels[strategy]
  } else if (phase === 'BUILDING') {
    deployProgress = state.buildProgress
    deployLabel = state.buildProgress <= 50 ? 'CI Build' : 'Push Registry'
  } else if (strategy === 'recreate') {
    if (phase === 'TERMINATING') {
      deployProgress = state.deployProgress * 0.4
      deployLabel = `Terminating ${currentVersion}`
    } else if (phase === 'DEPLOYING') {
      deployProgress = 40 + state.deployProgress * 0.6
      deployLabel = `Pushing image \u2192 containers`
    }
  } else if (strategy === 'rolling') {
    deployProgress = state.rollingProgress
    deployLabel = `Rolling ${currentVersion} \u2192 ${newVersion}`
  } else if (strategy === 'blue-green') {
    deployProgress = phase === 'DEPLOYING' ? state.greenDeployProgress : state.deployProgress
    deployLabel = phase === 'DEPLOYING' ? `Deploying ${newVersion} \u2192 Green` : 'Switching traffic'
  } else if (strategy === 'canary') {
    if (phase === 'CANARY_DEPLOYING') {
      deployProgress = state.canaryDeployProgress || 0
      deployLabel = `Building canary ${newVersion}`
    } else {
      deployProgress = canaryPercent
      deployLabel = `Canary ${canaryPercent}% \u00b7 Stable ${100 - canaryPercent}%`
    }
  }
  if (phase === 'COMPLETE') {
    deployProgress = 100
    deployLabel = state.isRollback ? `Rolled back to ${currentVersion}` : `${newVersion} deployed`
  }
  // Override labels for rollback mode
  if (state.isRollback && phase !== 'COMPLETE') {
    if (strategy === 'recreate') {
      deployLabel = phase === 'TERMINATING' ? `Terminating ${currentVersion}` : `Redeploying ${newVersion}`
    } else if (strategy === 'rolling') {
      deployLabel = `Rolling back to ${newVersion}`
    } else if (strategy === 'blue-green') {
      deployLabel = phase === 'DEPLOYING' ? `Updating Blue with ${newVersion}` : phase === 'GREEN_READY' ? 'Ready to switch' : 'Switching to Blue'
    } else if (strategy === 'canary') {
      if (phase === 'CANARY_ACTIVE') deployLabel = `Draining canary \u00b7 ${canaryPercent}%`
      else if (phase === 'CANARY_DEPLOYING') deployLabel = `Deploying canary ${newVersion}`
    }
  }

  return (
    <div className="p-4" style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>
      {createPortal(
        <AnimatePresence>
          {helpModal && <HelpModal docKey={helpModal} onClose={() => setHelpModal(null)} />}
        </AnimatePresence>,
        document.body
      )}

      {/* Header */}
      <div className="flex items-center gap-2 pb-3 mb-3 border-b border-white/8">
        <div className="w-1.5 h-1.5 rounded-full" style={{ background: phaseBadgeColor, boxShadow: `0 0 8px ${phaseBadgeColor}` }} />
        <span className="text-[9px] font-bold tracking-[0.15em] text-slate-400 uppercase">Cockpit</span>
        <span
          className="ml-auto text-[8px] font-bold tabular-nums px-2 py-0.5 rounded-md uppercase tracking-wider"
          style={{
            color: phaseBadgeColor,
            background: `${phaseBadgeColor}1a`,
            border: `1px solid ${phaseBadgeColor}55`,
          }}
        >
          {phaseBadgeLabel}
        </span>
      </div>

      {/* Strategy + Controls Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        {/* Strategy selector */}
        <div>
          <span className="text-[8px] font-bold tracking-[0.15em] text-slate-500 uppercase mb-1.5 block">Strategy</span>
          <div className="grid grid-cols-2 gap-1.5">
            {STRATEGIES.map(({ key, label }) => {
              const active = strategy === key
              const color = STRATEGY_COLORS[key]
              return (
                <button
                  key={key}
                  onClick={() => onSetStrategy(key)}
                  className="relative rounded-lg px-2.5 py-2 text-[9px] font-bold tracking-wider uppercase transition-all text-left"
                  style={active ? {
                    background: `${color}22`,
                    border: `1.5px solid ${color}88`,
                    color,
                    boxShadow: `0 0 10px ${color}22`,
                  } : {
                    background: 'rgba(255,255,255,0.03)',
                    border: '1.5px solid rgba(255,255,255,0.12)',
                    color: '#94a3b8',
                  }}
                >
                  {label}
                  <span
                    className="absolute top-1 right-1 p-0.5 cursor-help transition-opacity"
                    style={{ opacity: active ? 0.7 : 0.3 }}
                    onClick={e => { e.stopPropagation(); setHelpModal(key) }}
                  >
                    <HelpCircle className="w-3 h-3" />
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Strategy-specific controls */}
        <div>
          {strategy === 'rolling' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[8px] font-bold tracking-[0.15em] text-slate-500 uppercase">Batch Size</span>
                <span className="text-lg font-bold tabular-nums text-amber-400">{batchSize}</span>
              </div>
              <input
                type="range" min={1} max={5} step={1} value={batchSize}
                onChange={e => onSetBatchSize(Number(e.target.value))}
                className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #f59e0b ${((batchSize - 1) / 4) * 100}%, rgba(255,255,255,0.08) ${((batchSize - 1) / 4) * 100}%)`,
                }}
              />
              <div className="flex justify-between text-[7px] text-slate-600 mt-0.5">
                <span>1 at a time</span>
                <span>5 at once</span>
              </div>
            </div>
          )}

          {strategy === 'canary' && (
            <div className="space-y-2">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[8px] font-bold tracking-[0.15em] text-slate-500 uppercase">Canary Target</span>
                  <span className="text-lg font-bold tabular-nums text-orange-400">{targetCanaryPercent}%</span>
                </div>
                <input
                  type="range" min={1} max={100} step={1} value={targetCanaryPercent}
                  onChange={e => onSetCanaryTarget(Number(e.target.value))}
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
                  style={{
                    background: `linear-gradient(to right, #F6821F ${targetCanaryPercent}%, rgba(255,255,255,0.08) ${targetCanaryPercent}%)`,
                  }}
                />
              </div>
              <button
                onClick={() => onSetAutoPromote(!autoPromote)}
                className="flex items-center gap-2 text-[9px] font-bold tracking-wider uppercase rounded-lg px-3 py-1.5 border transition-colors w-full"
                style={{
                  color: autoPromote ? '#22c55e' : '#94a3b8',
                  borderColor: autoPromote ? 'rgba(34,197,94,0.4)' : 'rgba(255,255,255,0.12)',
                  background: autoPromote ? 'rgba(34,197,94,0.1)' : 'rgba(255,255,255,0.03)',
                }}
              >
                {autoPromote ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                Auto-promote
              </button>
            </div>
          )}

          {strategy === 'recreate' && (
            <div className="flex items-center justify-center h-full text-[8px] text-slate-600 italic">
              No parameters — full stop, full restart
            </div>
          )}

          {strategy === 'blue-green' && (
            <div>
              <button
                onClick={() => onSetBgAutoPromote(!bgAutoPromote)}
                className="flex items-center gap-2 text-[9px] font-bold tracking-wider uppercase rounded-lg px-3 py-1.5 border transition-colors w-full"
                style={{
                  color: bgAutoPromote ? '#22c55e' : '#94a3b8',
                  borderColor: bgAutoPromote ? 'rgba(34,197,94,0.4)' : 'rgba(255,255,255,0.12)',
                  background: bgAutoPromote ? 'rgba(34,197,94,0.1)' : 'rgba(255,255,255,0.03)',
                }}
              >
                {bgAutoPromote ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                Auto-promote
              </button>
              <span className="text-[7px] text-slate-600 mt-1 block">
                {bgAutoPromote ? 'Auto-switch after healthchecks pass' : 'Manual switch · use "Switch Traffic" button'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Deploy progress */}
      {(isDeploying || phase === 'COMPLETE') && (
        <div className="mb-3">
          <DeployProgress progress={deployProgress} label={deployLabel} simTime={formatSimTime(simulatedElapsed)} />
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-2">
        <button
          onClick={onDeploy}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[10px] font-bold tracking-widest uppercase transition-all deploy-btn-pulse"
          style={{
            background: `linear-gradient(135deg, ${strategyColor}44, ${strategyColor}22)`,
            border: `1.5px solid ${strategyColor}88`,
            color: '#fff',
            boxShadow: `0 0 16px ${strategyColor}33`,
          }}
        >
          <Rocket className="w-4 h-4" />
          Deploy {newVersion}
        </button>

        {strategy === 'blue-green' && phase === 'GREEN_READY' && (
          <button
            onClick={onSwitchTraffic}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[10px] font-bold tracking-widest uppercase border-2 border-purple-500/50 text-purple-300 bg-purple-500/15 hover:bg-purple-500/25 transition-all"
            style={{ boxShadow: '0 0 12px rgba(139,92,246,0.2)' }}
          >
            <ArrowRightLeft className="w-4 h-4" />
            Switch Traffic
          </button>
        )}

        <button
          onClick={onRollback}
          disabled={phase === 'IDLE' || phase === 'BUILDING' || phase === 'ROLLING_BACK' || state.isRollback || state.rolledBack}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-[9px] font-bold tracking-wider uppercase border transition-colors"
          style={{
            borderColor: (phase !== 'IDLE' && phase !== 'BUILDING' && phase !== 'ROLLING_BACK' && !state.isRollback && !state.rolledBack) ? 'rgba(239,68,68,0.4)' : 'rgba(255,255,255,0.08)',
            color: (phase !== 'IDLE' && phase !== 'BUILDING' && phase !== 'ROLLING_BACK' && !state.isRollback && !state.rolledBack) ? '#f87171' : '#334155',
            background: (phase !== 'IDLE' && phase !== 'BUILDING' && phase !== 'ROLLING_BACK' && !state.isRollback && !state.rolledBack) ? 'rgba(239,68,68,0.08)' : 'transparent',
            opacity: (phase === 'IDLE' || phase === 'BUILDING' || phase === 'ROLLING_BACK' || state.isRollback || state.rolledBack) ? 0.3 : 1,
            cursor: (phase === 'IDLE' || phase === 'BUILDING' || phase === 'ROLLING_BACK' || state.isRollback || state.rolledBack) ? 'not-allowed' : 'pointer',
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Rollback
        </button>

        <button
          onClick={onReset}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-[9px] font-bold tracking-wider uppercase border border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/20 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>
    </div>
  )
}
