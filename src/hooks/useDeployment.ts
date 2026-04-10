import { useState, useEffect, useRef } from 'react'

// --- Strategy types ---------------------------------------------------------
export type DeployStrategy = 'recreate' | 'rolling' | 'blue-green' | 'canary'

// --- Deploy phases ----------------------------------------------------------
export type DeployPhase =
  | 'IDLE'
  | 'BUILDING'
  | 'TERMINATING'
  | 'DEPLOYING'
  | 'ROLLING'
  | 'GREEN_READY'
  | 'SWITCHING'
  | 'CANARY_DEPLOYING'
  | 'CANARY_ACTIVE'
  | 'PROMOTING'
  | 'COMPLETE'
  | 'ROLLING_BACK'

export type InstanceState = 'old' | 'updating' | 'new'
export type RiskScore = 'LOW' | 'MEDIUM' | 'HIGH'

export interface LogEntry {
  id: string
  timestamp: Date
  message: string
}

export interface DeploymentState {
  strategy: DeployStrategy
  phase: DeployPhase

  currentVersion: string
  newVersion: string
  previousVersion: string  // version before deploy, for rollback from COMPLETE

  // Time-lapse timer (simulated seconds)
  simulatedElapsed: number

  // CI Build progress (all strategies)
  buildProgress: number

  // Recreate
  downtimeSimSeconds: number
  deployProgress: number

  // Rolling
  totalInstances: number
  batchSize: number
  updatedInstances: number
  instanceStates: InstanceState[]
  rollingProgress: number

  // Blue-Green
  activeEnvironment: 'blue' | 'green'
  greenDeployProgress: number
  greenReady: boolean

  // Canary
  canaryPercent: number
  targetCanaryPercent: number
  autoPromote: boolean
  canaryDeployProgress: number
  canaryErrorRate: number
  stableErrorRate: number

  // Blue-Green auto-promote
  bgAutoPromote: boolean
  healthCheckTicks: number

  // Metrics
  rollbackTimeEstimate: number  // simulated seconds
  riskScore: RiskScore

  // Rollback state
  isRollback: boolean
  rolledBack: boolean   // true after rollback completes — locks rollback until next deploy

  logs: LogEntry[]
}

// --- Constants ---------------------------------------------------------------
const TOTAL_INSTANCES = 5
const UPDATE_INTERVAL_MS = 500
export const INSTANCE_NAMES = ['web-1', 'web-2', 'web-3', 'web-4', 'web-5']

// Each real-time tick = 30 simulated seconds (time-lapse)
const SIM_RATE = 30

// CI Build + Push Registry ticks (all strategies go through this first)
const BUILDING_TICKS = 8

// Recreate timing (ticks) — 3+4=7 ticks * 30s = 3.5min downtime
const RECREATE_TERMINATE_TICKS = 3
const RECREATE_DEPLOY_TICKS = 4

// Rolling timing (ticks per batch) — at 500ms interval, 5 ticks = 2.5s per pod
const ROLLING_TICKS_PER_BATCH = 5

// Blue-Green deploy ticks
const BG_DEPLOY_TICKS = 10
const BG_SWITCH_TICKS = 4

// Canary deploy ticks (build before traffic)
const CANARY_DEPLOY_TICKS = 8

// Canary auto-promote interval (ticks)
const CANARY_PROMOTE_INTERVAL = 6
const CANARY_PROMOTE_STEP = 10

const generateLogId = () => Math.random().toString(36).substring(2, 9)

// --- Time formatting ---------------------------------------------------------
export function formatSimTime(simSeconds: number): string {
  if (simSeconds <= 0) return '\u2014'
  const m = Math.floor(simSeconds / 60)
  const s = simSeconds % 60
  if (m === 0) return `${s}s`
  if (s === 0) return `${m}m`
  return `${m}m ${s}s`
}

// --- Risk calculation --------------------------------------------------------
function computeRisk(strategy: DeployStrategy, phase: DeployPhase, canaryPercent: number): RiskScore {
  if (phase === 'IDLE' || phase === 'COMPLETE') return 'LOW'
  switch (strategy) {
    case 'recreate': return 'HIGH'
    case 'rolling': return 'MEDIUM'
    case 'blue-green': return phase === 'SWITCHING' ? 'MEDIUM' : 'LOW'
    case 'canary':
      if (canaryPercent <= 10) return 'LOW'
      if (canaryPercent <= 50) return 'MEDIUM'
      return 'HIGH'
  }
}

// --- Rollback time estimate (simulated seconds) ------------------------------
function computeRollbackTime(strategy: DeployStrategy, phase: DeployPhase, updatedInstances: number): number {
  if (phase === 'IDLE' || phase === 'COMPLETE') return 0
  switch (strategy) {
    case 'recreate': return 300       // ~5 min redeploy
    case 'rolling': return updatedInstances * 120  // ~2 min per node re-roll
    case 'blue-green': return 15      // instant switch back
    case 'canary': return 10          // drop canary traffic
  }
}

// --- Initial state -----------------------------------------------------------
function createInitialState(): DeploymentState {
  return {
    strategy: 'blue-green',
    phase: 'IDLE',
    currentVersion: 'v1.2.3',
    newVersion: 'v1.3.0',
    previousVersion: 'v1.2.3',
    simulatedElapsed: 0,
    buildProgress: 0,
    downtimeSimSeconds: 0,
    deployProgress: 0,
    totalInstances: TOTAL_INSTANCES,
    batchSize: 1,
    updatedInstances: 0,
    instanceStates: Array(TOTAL_INSTANCES).fill('old') as InstanceState[],
    rollingProgress: 0,
    activeEnvironment: 'blue',
    greenDeployProgress: 0,
    greenReady: false,
    canaryPercent: 0,
    targetCanaryPercent: 5,
    autoPromote: true,
    canaryDeployProgress: 0,
    canaryErrorRate: 0.1,
    stableErrorRate: 0.05,
    bgAutoPromote: true,
    healthCheckTicks: 0,
    rollbackTimeEstimate: 0,
    riskScore: 'LOW',
    isRollback: false,
    rolledBack: false,
    logs: [{
      id: generateLogId(),
      timestamp: new Date(),
      message: '[SYSTEM] Deployment Simulation online \u2014 Blue-Green selected \u00b7 awaiting deploy command.',
    }],
  }
}

// --- Hook --------------------------------------------------------------------
export function useDeployment() {
  const [state, setState] = useState<DeploymentState>(createInitialState)
  const pendingLogsRef = useRef<string[]>([])
  const tickCounterRef = useRef(0)

  const flushPendingLogs = (prevLogs: LogEntry[]): LogEntry[] => {
    if (pendingLogsRef.current.length === 0) return prevLogs
    const now = new Date()
    const next = [
      ...prevLogs,
      ...pendingLogsRef.current.map(message => ({
        id: generateLogId(),
        timestamp: now,
        message,
      })),
    ].slice(-30)
    pendingLogsRef.current = []
    return next
  }

  const queueLog = (message: string) => {
    pendingLogsRef.current.push(message)
  }

  useEffect(() => {
    const interval = setInterval(() => {
      setState(prev => {
        const { strategy, phase } = prev
        tickCounterRef.current++

        if (phase === 'IDLE' || phase === 'COMPLETE') {
          const logs = flushPendingLogs(prev.logs)
          if (logs !== prev.logs) return { ...prev, logs }
          return prev
        }

        // Accumulate simulated elapsed time every active tick
        const newElapsed = prev.simulatedElapsed + SIM_RATE

        // ================================================================
        // BUILDING (CI Build + Push Registry — all strategies)
        // ================================================================
        if (phase === 'BUILDING') {
          const newBuildProgress = Math.min(100, prev.buildProgress + (100 / BUILDING_TICKS))

          if (newBuildProgress >= 100) {
            queueLog(`[BUILD] CI Build + Push complete \u00b7 image ${prev.newVersion} ready`)
            // Transition to strategy-specific phase
            switch (strategy) {
              case 'recreate': {
                queueLog(`[DEPLOY \u00b7 RECREATE] Terminating ${prev.currentVersion}...`)
                return {
                  ...prev, phase: 'TERMINATING', buildProgress: 100, deployProgress: 0, downtimeSimSeconds: 0,
                  simulatedElapsed: newElapsed, riskScore: 'HIGH' as RiskScore, rollbackTimeEstimate: 300,
                  logs: flushPendingLogs(prev.logs),
                }
              }
              case 'rolling': {
                queueLog(`[DEPLOY \u00b7 ROLLING] Starting rollout \u00b7 batch: ${prev.batchSize}`)
                tickCounterRef.current = 0
                return {
                  ...prev, phase: 'ROLLING', buildProgress: 100, updatedInstances: 0,
                  instanceStates: Array(TOTAL_INSTANCES).fill('old') as InstanceState[],
                  rollingProgress: 0, simulatedElapsed: newElapsed, riskScore: 'MEDIUM' as RiskScore,
                  rollbackTimeEstimate: computeRollbackTime('rolling', 'ROLLING', 0),
                  logs: flushPendingLogs(prev.logs),
                }
              }
              case 'blue-green': {
                queueLog(`[DEPLOY \u00b7 BLUE-GREEN] Deploying ${prev.newVersion} to Green...`)
                return {
                  ...prev, phase: 'DEPLOYING', buildProgress: 100, greenDeployProgress: 0, greenReady: false,
                  deployProgress: 0, simulatedElapsed: newElapsed, riskScore: 'LOW' as RiskScore, rollbackTimeEstimate: 15,
                  logs: flushPendingLogs(prev.logs),
                }
              }
              case 'canary': {
                queueLog(`[DEPLOY \u00b7 CANARY] Deploying canary pod ${prev.newVersion}...`)
                return {
                  ...prev, phase: 'CANARY_DEPLOYING', buildProgress: 100, canaryPercent: 0,
                  canaryDeployProgress: 0, simulatedElapsed: newElapsed, riskScore: 'LOW' as RiskScore, rollbackTimeEstimate: 10,
                  logs: flushPendingLogs(prev.logs),
                }
              }
            }
          }

          const label = newBuildProgress <= 50 ? 'CI Build' : 'Push Registry'
          queueLog(`[BUILD] ${label} \u00b7 ${Math.round(newBuildProgress)}%`)
          return {
            ...prev,
            buildProgress: newBuildProgress,
            simulatedElapsed: newElapsed,
            logs: flushPendingLogs(prev.logs),
          }
        }

        // ================================================================
        // RECREATE
        // ================================================================
        if (strategy === 'recreate') {
          if (phase === 'TERMINATING') {
            const newProgress = Math.min(100, prev.deployProgress + (100 / RECREATE_TERMINATE_TICKS))
            const newDowntime = prev.downtimeSimSeconds + SIM_RATE

            if (newProgress >= 100) {
              queueLog(`[DEPLOY \u00b7 RECREATE] ${prev.currentVersion} terminated \u00b7 downtime: ${formatSimTime(newDowntime)}`)
              queueLog(`[DEPLOY \u00b7 RECREATE] Deploying ${prev.newVersion}...`)
              return {
                ...prev,
                phase: 'DEPLOYING',
                deployProgress: 0,
                downtimeSimSeconds: newDowntime,
                simulatedElapsed: newElapsed,
                riskScore: computeRisk('recreate', 'DEPLOYING', 0),
                logs: flushPendingLogs(prev.logs),
              }
            }

            queueLog(`[DEPLOY \u00b7 RECREATE] Terminating ${prev.currentVersion} \u00b7 ${Math.round(newProgress)}% \u00b7 downtime: ${formatSimTime(newDowntime)}`)
            return {
              ...prev,
              deployProgress: newProgress,
              downtimeSimSeconds: newDowntime,
              simulatedElapsed: newElapsed,
              logs: flushPendingLogs(prev.logs),
            }
          }

          if (phase === 'DEPLOYING') {
            const newProgress = Math.min(100, prev.deployProgress + (100 / RECREATE_DEPLOY_TICKS))
            const newDowntime = prev.downtimeSimSeconds + SIM_RATE

            if (newProgress >= 100) {
              queueLog(`[DEPLOY \u00b7 RECREATE] ${prev.newVersion} deployed \u00b7 total downtime: ${formatSimTime(newDowntime)} \u00b7 service restored`)
              return {
                ...prev,
                phase: 'COMPLETE',
                deployProgress: 100,
                downtimeSimSeconds: newDowntime,
                simulatedElapsed: newElapsed,
                currentVersion: prev.newVersion,
                riskScore: 'LOW',
                rollbackTimeEstimate: 0,
                isRollback: false,
                logs: flushPendingLogs(prev.logs),
              }
            }

            queueLog(`[DEPLOY \u00b7 RECREATE] Deploying ${prev.newVersion} \u00b7 ${Math.round(newProgress)}% \u00b7 downtime: ${formatSimTime(newDowntime)}`)
            return {
              ...prev,
              deployProgress: newProgress,
              downtimeSimSeconds: newDowntime,
              simulatedElapsed: newElapsed,
              logs: flushPendingLogs(prev.logs),
            }
          }
        }

        // ================================================================
        // ROLLING
        // ================================================================
        if (strategy === 'rolling' && phase === 'ROLLING') {
          const { batchSize, updatedInstances, instanceStates: prevStates } = prev
          // Use (counter-1) to align: deploy sets counter=0, first increment=1, (1-1)%2=0 → START
          const tickInBatch = (tickCounterRef.current - 1) % ROLLING_TICKS_PER_BATCH
          const newStates = [...prevStates]

          if (updatedInstances >= TOTAL_INSTANCES) {
            queueLog(`[DEPLOY \u00b7 ROLLING] All nodes (${INSTANCE_NAMES.join(', ')}) running ${prev.newVersion} \u00b7 rollout complete \u00b7 ${formatSimTime(newElapsed)}`)
            return {
              ...prev,
              phase: 'COMPLETE',
              rollingProgress: 100,
              instanceStates: newStates,
              currentVersion: prev.newVersion,
              simulatedElapsed: newElapsed,
              riskScore: 'LOW',
              rollbackTimeEstimate: 0,              isRollback: false,              logs: flushPendingLogs(prev.logs),
            }
          }

          if (tickInBatch === 0) {
            const batchEnd = Math.min(updatedInstances + batchSize, TOTAL_INSTANCES)
            for (let i = updatedInstances; i < batchEnd; i++) {
              newStates[i] = 'updating'
            }
            queueLog(`[DEPLOY \u00b7 ROLLING] Updating ${INSTANCE_NAMES[updatedInstances]}${batchSize > 1 ? `\u2013${INSTANCE_NAMES[batchEnd - 1]}` : ''} \u00b7 ${prev.currentVersion} \u2192 ${prev.newVersion}`)
          }

          if (tickInBatch === ROLLING_TICKS_PER_BATCH - 1) {
            const batchEnd = Math.min(updatedInstances + batchSize, TOTAL_INSTANCES)
            for (let i = updatedInstances; i < batchEnd; i++) {
              newStates[i] = 'new'
            }
            const newUpdated = batchEnd
            const progress = Math.round((newUpdated / TOTAL_INSTANCES) * 100)
            queueLog(`[DEPLOY \u00b7 ROLLING] ${INSTANCE_NAMES[updatedInstances]}${batchSize > 1 ? `\u2013${INSTANCE_NAMES[batchEnd - 1]}` : ''} updated to ${prev.newVersion} \u00b7 ${progress}%`)

            return {
              ...prev,
              updatedInstances: newUpdated,
              instanceStates: newStates,
              rollingProgress: progress,
              simulatedElapsed: newElapsed,
              rollbackTimeEstimate: computeRollbackTime('rolling', 'ROLLING', newUpdated),
              logs: flushPendingLogs(prev.logs),
            }
          }

          return { ...prev, instanceStates: newStates, simulatedElapsed: newElapsed, logs: flushPendingLogs(prev.logs) }
        }

        // ================================================================
        // BLUE-GREEN
        // ================================================================
        if (strategy === 'blue-green') {
          if (phase === 'DEPLOYING') {
            const newProgress = Math.min(100, prev.greenDeployProgress + (100 / BG_DEPLOY_TICKS))

            if (newProgress >= 100) {
              queueLog(`[DEPLOY \u00b7 BLUE-GREEN] Green environment ready \u00b7 ${prev.newVersion} deployed \u00b7 ${prev.bgAutoPromote ? 'running healthchecks...' : 'awaiting traffic switch'}`)
              return {
                ...prev,
                phase: 'GREEN_READY',
                greenDeployProgress: 100,
                greenReady: true,
                healthCheckTicks: 0,
                simulatedElapsed: newElapsed,
                riskScore: 'LOW',
                logs: flushPendingLogs(prev.logs),
              }
            }

            queueLog(`[DEPLOY \u00b7 BLUE-GREEN] Deploying to Green \u00b7 ${Math.round(newProgress)}%`)
            return { ...prev, greenDeployProgress: newProgress, simulatedElapsed: newElapsed, logs: flushPendingLogs(prev.logs) }
          }

          if (phase === 'SWITCHING') {
            const switchProgress = Math.min(100, prev.deployProgress + (100 / BG_SWITCH_TICKS))
            const label = prev.isRollback ? 'ROLLBACK' : 'DEPLOY'

            if (switchProgress >= 100) {
              const newEnv = prev.activeEnvironment === 'blue' ? 'green' : 'blue'
              queueLog(`[${label} \u00b7 BLUE-GREEN] Traffic switched to ${newEnv.toUpperCase()} \u00b7 ${prev.newVersion} is now live \u00b7 zero downtime`)
              return {
                ...prev,
                phase: 'COMPLETE',
                activeEnvironment: newEnv as 'blue' | 'green',
                deployProgress: 100,
                currentVersion: prev.newVersion,
                simulatedElapsed: newElapsed,
                riskScore: 'LOW',
                rollbackTimeEstimate: 0,
                isRollback: false,
                logs: flushPendingLogs(prev.logs),
              }
            }

            queueLog(`[${label} \u00b7 BLUE-GREEN] Switching traffic \u00b7 ${Math.round(switchProgress)}%`)
            return { ...prev, deployProgress: switchProgress, simulatedElapsed: newElapsed, logs: flushPendingLogs(prev.logs) }
          }

          // GREEN_READY — auto-promote or waiting for user action
          if (prev.bgAutoPromote) {
            const newHCTicks = prev.healthCheckTicks + 1
            if (newHCTicks <= 2) {
              queueLog(`[DEPLOY \u00b7 BLUE-GREEN] Healthcheck ${newHCTicks}/2 \u00b7 validating Green...`)
              return { ...prev, healthCheckTicks: newHCTicks, simulatedElapsed: newElapsed, logs: flushPendingLogs(prev.logs) }
            }
            queueLog(`[DEPLOY \u00b7 BLUE-GREEN] Healthchecks passed \u2713 \u00b7 Auto-switching traffic to Green`)
            return {
              ...prev, phase: 'SWITCHING', deployProgress: 0,
              healthCheckTicks: newHCTicks,
              riskScore: 'MEDIUM' as RiskScore,
              simulatedElapsed: newElapsed,
              logs: flushPendingLogs(prev.logs),
            }
          }
          const logs = flushPendingLogs(prev.logs)
          if (logs !== prev.logs) return { ...prev, logs }
          return prev
        }

        // ================================================================
        // CANARY
        // ================================================================
        if (strategy === 'canary') {
          // First: deploy canary pod (build phase)
          if (phase === 'CANARY_DEPLOYING') {
            const newProgress = Math.min(100, prev.canaryDeployProgress + (100 / CANARY_DEPLOY_TICKS))

            if (newProgress >= 100) {
              const startPct = prev.targetCanaryPercent || 5
              queueLog(`[DEPLOY \u00b7 CANARY] Canary pod ready \u00b7 ${prev.newVersion} deployed \u00b7 starting traffic at ${startPct}%`)
              return {
                ...prev,
                phase: 'CANARY_ACTIVE',
                canaryDeployProgress: 100,
                canaryPercent: startPct,
                simulatedElapsed: newElapsed,
                riskScore: computeRisk('canary', 'CANARY_ACTIVE', startPct),
                logs: flushPendingLogs(prev.logs),
              }
            }

            queueLog(`[DEPLOY \u00b7 CANARY] Building canary \u00b7 ${Math.round(newProgress)}%`)
            return {
              ...prev,
              canaryDeployProgress: newProgress,
              simulatedElapsed: newElapsed,
              logs: flushPendingLogs(prev.logs),
            }
          }

          // Then: traffic splitting
          if (phase === 'CANARY_ACTIVE') {
          // ROLLBACK DRAIN: if isRollback, decrease canary % to 0
          if (prev.isRollback) {
            const newCanaryPercent = Math.max(0, prev.canaryPercent - CANARY_PROMOTE_STEP)
            if (newCanaryPercent <= 0) {
              queueLog(`[ROLLBACK] Canary traffic drained · 100% stable on ${prev.currentVersion} · canary pod removed`)
              return {
                ...prev,
                phase: 'COMPLETE',
                canaryPercent: 0,
                canaryDeployProgress: 0,
                currentVersion: prev.currentVersion,
                simulatedElapsed: newElapsed,
                riskScore: 'LOW',
                rollbackTimeEstimate: 0,
                isRollback: false,
                logs: flushPendingLogs(prev.logs),
              }
            }
            queueLog(`[ROLLBACK] Draining canary traffic · Canary: ${newCanaryPercent}% · Stable: ${100 - newCanaryPercent}%`)
            return {
              ...prev,
              canaryPercent: newCanaryPercent,
              simulatedElapsed: newElapsed,
              riskScore: computeRisk('canary', 'CANARY_ACTIVE', newCanaryPercent),
              logs: flushPendingLogs(prev.logs),
            }
          }

          // NORMAL CANARY TRAFFIC LOGIC
          const newCanaryError = Math.max(0, 0.1 + (Math.random() - 0.5) * 0.15)
          const newStableError = Math.max(0, 0.05 + (Math.random() - 0.5) * 0.08)
          let newCanaryPercent = prev.canaryPercent

          if (prev.autoPromote && tickCounterRef.current % CANARY_PROMOTE_INTERVAL === 0) {
            newCanaryPercent = Math.min(100, prev.canaryPercent + CANARY_PROMOTE_STEP)
            queueLog(`[DEPLOY \u00b7 CANARY] Auto-promote \u00b7 Canary: ${newCanaryPercent}% \u00b7 Stable: ${100 - newCanaryPercent}% \u00b7 err: ${newCanaryError.toFixed(2)}%`)
          }

          if (!prev.autoPromote && prev.canaryPercent !== prev.targetCanaryPercent) {
            const step = prev.targetCanaryPercent > prev.canaryPercent ? 5 : -5
            newCanaryPercent = step > 0
              ? Math.min(prev.targetCanaryPercent, prev.canaryPercent + step)
              : Math.max(prev.targetCanaryPercent, prev.canaryPercent + step)
            queueLog(`[DEPLOY \u00b7 CANARY] Traffic split \u00b7 Stable: ${100 - newCanaryPercent}% \u00b7 Canary: ${newCanaryPercent}%`)
          }

          if (tickCounterRef.current % 3 === 0 && prev.canaryPercent === newCanaryPercent) {
            queueLog(`[METRICS] Canary: ${newCanaryPercent}% \u00b7 err: ${newCanaryError.toFixed(2)}% \u00b7 Stable: ${100 - newCanaryPercent}% \u00b7 err: ${newStableError.toFixed(2)}%`)
          }

          if (newCanaryPercent >= 100) {
            queueLog(`[DEPLOY \u00b7 CANARY] Full promotion complete \u00b7 ${prev.newVersion} serving 100% traffic \u00b7 ${formatSimTime(newElapsed)}`)
            return {
              ...prev,
              phase: 'COMPLETE',
              canaryPercent: 100,
              canaryErrorRate: newCanaryError,
              stableErrorRate: newStableError,
              currentVersion: prev.newVersion,
              simulatedElapsed: newElapsed,
              riskScore: 'LOW',
              rollbackTimeEstimate: 0,              isRollback: false,              logs: flushPendingLogs(prev.logs),
            }
          }

          return {
            ...prev,
            canaryPercent: newCanaryPercent,
            canaryErrorRate: newCanaryError,
            stableErrorRate: newStableError,
            simulatedElapsed: newElapsed,
            riskScore: computeRisk('canary', 'CANARY_ACTIVE', newCanaryPercent),
            rollbackTimeEstimate: computeRollbackTime('canary', 'CANARY_ACTIVE', 0),
            logs: flushPendingLogs(prev.logs),
          }
          } // end CANARY_ACTIVE
        } // end canary

        // ================================================================
        // ROLLING BACK
        // ================================================================
        if (phase === 'ROLLING_BACK') {
          const rollbackProgress = Math.min(100, prev.deployProgress + 20)

          if (rollbackProgress >= 100) {
            queueLog(`[ROLLBACK] Rollback complete \u00b7 ${prev.currentVersion} restored \u00b7 system nominal`)
            return {
              ...prev,
              phase: 'IDLE',
              deployProgress: 0,
              greenDeployProgress: 0,
              greenReady: false,
              healthCheckTicks: 0,
              canaryPercent: 0,
              updatedInstances: 0,
              instanceStates: Array(TOTAL_INSTANCES).fill('old') as InstanceState[],
              rollingProgress: 0,
              downtimeSimSeconds: 0,
              simulatedElapsed: 0,
              activeEnvironment: prev.activeEnvironment,
              riskScore: 'LOW',
              rollbackTimeEstimate: 0,
              logs: flushPendingLogs(prev.logs),
            }
          }

          queueLog(`[ROLLBACK] Reverting \u00b7 ${Math.round(rollbackProgress)}%`)
          return { ...prev, deployProgress: rollbackProgress, simulatedElapsed: newElapsed, logs: flushPendingLogs(prev.logs) }
        }

        const logs = flushPendingLogs(prev.logs)
        if (logs !== prev.logs) return { ...prev, logs }
        return prev
      })
    }, UPDATE_INTERVAL_MS)

    return () => clearInterval(interval)
  }, [])

  // --- Controls ---------------------------------------------------------------
  const controls = {
    setStrategy: (s: DeployStrategy) => {
      setState(prev => {
        if (prev.phase !== 'IDLE' && prev.phase !== 'COMPLETE') return prev
        const msgs: Record<DeployStrategy, string> = {
          recreate: '[STRATEGY] Recreate (Big Bang) selected \u00b7 full downtime during deploy',
          rolling: '[STRATEGY] Rolling selected \u00b7 zero-downtime incremental rollout',
          'blue-green': '[STRATEGY] Blue-Green selected \u00b7 instant rollback capability',
          canary: '[STRATEGY] Canary selected \u00b7 progressive traffic shifting',
        }
        return {
          ...createInitialState(),
          strategy: s,
          logs: [...prev.logs, { id: generateLogId(), timestamp: new Date(), message: msgs[s] }].slice(-30),
        }
      })
    },

    setBatchSize: (n: number) => {
      setState(prev => {
        if (prev.phase !== 'IDLE' && prev.phase !== 'COMPLETE') return prev
        return { ...prev, batchSize: Math.max(1, Math.min(5, n)) }
      })
    },

    setCanaryTarget: (n: number) => {
      setState(prev => ({ ...prev, targetCanaryPercent: Math.max(0, Math.min(100, n)) }))
    },

    setAutoPromote: (v: boolean) => {
      setState(prev => {
        const log: LogEntry = {
          id: generateLogId(), timestamp: new Date(),
          message: v
            ? '[DEPLOY \u00b7 CANARY] Auto-promote ENABLED \u00b7 canary will auto-scale to 100%'
            : '[DEPLOY \u00b7 CANARY] Auto-promote DISABLED \u00b7 manual control active',
        }
        return { ...prev, autoPromote: v, logs: [...prev.logs, log].slice(-30) }
      })
    },

    setBgAutoPromote: (v: boolean) => {
      setState(prev => {
        const log: LogEntry = {
          id: generateLogId(), timestamp: new Date(),
          message: v
            ? '[DEPLOY \u00b7 BLUE-GREEN] Auto-promote ENABLED \u00b7 will auto-switch after healthchecks'
            : '[DEPLOY \u00b7 BLUE-GREEN] Auto-promote DISABLED \u00b7 manual switch required',
        }
        return { ...prev, bgAutoPromote: v, logs: [...prev.logs, log].slice(-30) }
      })
    },

    deploy: () => {
      setState(prev => {
        if (prev.phase !== 'IDLE' && prev.phase !== 'COMPLETE') return prev
        tickCounterRef.current = 0
        const base = { previousVersion: prev.currentVersion, currentVersion: prev.phase === 'COMPLETE' ? prev.previousVersion : prev.currentVersion, isRollback: false, rolledBack: false }

        switch (prev.strategy) {
          case 'recreate': {
            return {
              ...prev, ...base, phase: 'BUILDING', buildProgress: 0, deployProgress: 0, downtimeSimSeconds: 0,
              simulatedElapsed: 0, riskScore: 'LOW' as RiskScore, rollbackTimeEstimate: 300,
              logs: [...prev.logs, { id: generateLogId(), timestamp: new Date(), message: `[BUILD] Starting CI Build \u00b7 ${prev.newVersion}` }].slice(-30),
            }
          }
          case 'rolling': {
            return {
              ...prev, ...base, phase: 'BUILDING', buildProgress: 0,
              instanceStates: Array(TOTAL_INSTANCES).fill('old') as InstanceState[],
              rollingProgress: 0, simulatedElapsed: 0, riskScore: 'LOW' as RiskScore,
              rollbackTimeEstimate: computeRollbackTime('rolling', 'ROLLING', 0),
              logs: [...prev.logs, { id: generateLogId(), timestamp: new Date(), message: `[BUILD] Starting CI Build \u00b7 ${prev.newVersion}` }].slice(-30),
            }
          }
          case 'blue-green': {
            return {
              ...prev, ...base, phase: 'BUILDING', buildProgress: 0, greenDeployProgress: 0, greenReady: false,
              deployProgress: 0, simulatedElapsed: 0, riskScore: 'LOW' as RiskScore, rollbackTimeEstimate: 15,
              logs: [...prev.logs, { id: generateLogId(), timestamp: new Date(), message: `[BUILD] Starting CI Build \u00b7 ${prev.newVersion}` }].slice(-30),
            }
          }
          case 'canary': {
            return {
              ...prev, ...base, phase: 'BUILDING', buildProgress: 0, canaryPercent: 0,
              canaryDeployProgress: 0,
              simulatedElapsed: 0, riskScore: 'LOW' as RiskScore, rollbackTimeEstimate: 10,
              logs: [...prev.logs, { id: generateLogId(), timestamp: new Date(), message: `[BUILD] Starting CI Build \u00b7 ${prev.newVersion}` }].slice(-30),
            }
          }
        }
      })
    },

    switchTraffic: () => {
      setState(prev => {
        if (prev.strategy !== 'blue-green' || prev.phase !== 'GREEN_READY') return prev
        return {
          ...prev, phase: 'SWITCHING', deployProgress: 0, riskScore: 'MEDIUM' as RiskScore,
          logs: [...prev.logs, { id: generateLogId(), timestamp: new Date(), message: `[DEPLOY \u00b7 BLUE-GREEN] Switching traffic from ${prev.activeEnvironment.toUpperCase()} to ${prev.activeEnvironment === 'blue' ? 'GREEN' : 'BLUE'}` }].slice(-30),
        }
      })
    },

    rollback: () => {
      setState(prev => {
        // Can rollback during deploy OR after deploy is complete (not during build or already rolling back)
        if (prev.phase === 'IDLE' || prev.phase === 'BUILDING') return prev
        if (prev.isRollback || prev.rolledBack) return prev // already rolling back or already rolled back

        const fromComplete = prev.phase === 'COMPLETE'
        const rollbackTarget = fromComplete ? prev.previousVersion : prev.currentVersion
        const runningVersion = fromComplete ? prev.currentVersion : prev.newVersion

        tickCounterRef.current = 0

        switch (prev.strategy) {
          case 'recreate': {
            // Recreate rollback: terminate current → deploy rollback target (same animation)
            queueLog(`[ROLLBACK \u00b7 RECREATE] Terminating ${runningVersion} \u00b7 redeploying ${rollbackTarget}`)
            return {
              ...prev,
              phase: 'TERMINATING',
              isRollback: true,
              rolledBack: true,
              currentVersion: runningVersion,
              newVersion: rollbackTarget,
              buildProgress: 100,
              deployProgress: 0,
              downtimeSimSeconds: 0,
              simulatedElapsed: 0,
              riskScore: 'HIGH' as RiskScore,
              logs: flushPendingLogs(prev.logs),
            }
          }
          case 'rolling': {
            // Rolling rollback: re-roll all pods from runningVersion to rollbackTarget
            queueLog(`[ROLLBACK \u00b7 ROLLING] Re-rolling all nodes to ${rollbackTarget} \u00b7 batch: ${prev.batchSize}`)
            return {
              ...prev,
              phase: 'ROLLING',
              isRollback: true,
              rolledBack: true,
              currentVersion: runningVersion,
              newVersion: rollbackTarget,
              buildProgress: 100,
              instanceStates: Array(TOTAL_INSTANCES).fill('old') as InstanceState[],
              updatedInstances: 0,
              rollingProgress: 0,
              simulatedElapsed: 0,
              riskScore: 'MEDIUM' as RiskScore,
              logs: flushPendingLogs(prev.logs),
            }
          }
          case 'blue-green': {
            if (fromComplete) {
              // From COMPLETE: just switch traffic back to the old environment (instant rollback)
              const targetEnv = prev.activeEnvironment === 'blue' ? 'GREEN' : 'BLUE'
              queueLog(`[ROLLBACK \u00b7 BLUE-GREEN] Switching traffic back to ${targetEnv} \u00b7 restoring ${rollbackTarget}`)
              return {
                ...prev,
                phase: 'SWITCHING',
                isRollback: true,
                rolledBack: true,
                newVersion: rollbackTarget,
                deployProgress: 0,
                simulatedElapsed: 0,
                riskScore: 'LOW' as RiskScore,
                logs: flushPendingLogs(prev.logs),
              }
            } else {
              // Mid-deploy: traffic hasn't switched yet, just cancel green deployment
              queueLog(`[ROLLBACK \u00b7 BLUE-GREEN] Deployment cancelled \u00b7 traffic remains on ${prev.activeEnvironment.toUpperCase()} \u00b7 ${prev.currentVersion}`)
              return {
                ...prev,
                phase: 'IDLE',
                isRollback: false,
                rolledBack: true,
                greenDeployProgress: 0,
                greenReady: false,
                deployProgress: 0,
                healthCheckTicks: 0,
                buildProgress: 0,
                simulatedElapsed: 0,
                riskScore: 'LOW',
                rollbackTimeEstimate: 0,
                logs: flushPendingLogs(prev.logs),
              }
            }
          }
          case 'canary': {
            if (fromComplete) {
              // From COMPLETE: deploy a canary with the old version, then promote
              queueLog(`[ROLLBACK \u00b7 CANARY] Deploying canary pod with ${rollbackTarget}`)
              return {
                ...prev,
                phase: 'CANARY_DEPLOYING',
                isRollback: true,
                rolledBack: true,
                currentVersion: runningVersion,
                newVersion: rollbackTarget,
                buildProgress: 100,
                canaryPercent: 0,
                canaryDeployProgress: 0,
                simulatedElapsed: 0,
                riskScore: 'LOW' as RiskScore,
                logs: flushPendingLogs(prev.logs),
              }
            } else {
              // Mid-deploy: drain canary traffic to 0 via CANARY_ACTIVE with isRollback
              queueLog(`[ROLLBACK \u00b7 CANARY] Draining canary traffic \u00b7 restoring 100% stable on ${prev.currentVersion}`)
              return {
                ...prev,
                phase: 'CANARY_ACTIVE',
                isRollback: true,
                rolledBack: true,
                simulatedElapsed: 0,
                riskScore: 'HIGH' as RiskScore,
                logs: flushPendingLogs(prev.logs),
              }
            }
          }
        }
      })
    },

    reset: () => {
      setState(prev => ({
        ...createInitialState(),
        strategy: prev.strategy,
        batchSize: prev.batchSize,
      }))
    },

    resetSimulation: () => {
      setState(createInitialState())
    },
  }

  return { state, controls }
}
