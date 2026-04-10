import { DeploymentState, InstanceState, INSTANCE_NAMES } from '../../hooks/useDeployment'

interface DiagramProps {
  state: DeploymentState
}

// --- Particle Trail ---
function ParticleTrail({ pathId, color, count, duration }: {
  pathId: string; color: string; count: number; duration: number
}) {
  if (count <= 0) return null
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <circle key={i} r={i === 0 ? 3.5 : 2} fill={color} opacity={i === 0 ? 0.9 : 0.5}>
          <animateMotion
            dur={`${duration}s`}
            repeatCount="indefinite"
            begin={`${i * (duration / count)}s`}
            rotate="auto"
          >
            <mpath href={`#${pathId}`} />
          </animateMotion>
        </circle>
      ))}
    </>
  )
}

// --- Colors ---
const OLD_COLOR = '#3b82f6'
const NEW_COLOR = '#22c55e'
const UPDATING_COLOR = '#f59e0b'
const LB_COLOR = '#8b5cf6'
const DOWN_COLOR = '#ef4444'

function instanceColor(s: InstanceState): string {
  switch (s) {
    case 'old': return OLD_COLOR
    case 'updating': return UPDATING_COLOR
    case 'new': return NEW_COLOR
  }
}

// --- Shared SVG defs ---
function SharedDefs() {
  return (
    <defs>
      <filter id="glow" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="3" result="blur" />
        <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      <filter id="glow-strong" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="6" result="blur" />
        <feMerge><feMergeNode in="blur" /><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>
  )
}

// --- Traffic Source indicator ---
function TrafficSource({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x="-48" y="-14" width="96" height="28" rx="6" fill="rgba(148,163,184,0.06)" stroke="rgba(148,163,184,0.2)" strokeWidth="1" />
      <text textAnchor="middle" y="4" fill="#94a3b8" fontSize="9" fontWeight="700" letterSpacing="1.5" fontFamily="'JetBrains Mono', monospace">
        TRAFFIC IN
      </text>
    </g>
  )
}

// --- Router / LB node ---
function RouterNode({ x, y, label = 'LOAD BALANCER' }: { x: number; y: number; label?: string }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x="-32" y="-20" width="64" height="40" rx="8" fill="rgba(139,92,246,0.08)" stroke="rgba(139,92,246,0.35)" strokeWidth="1.5" />
      <text textAnchor="middle" y="3" fill="#a78bfa" fontSize="15" fontFamily="'JetBrains Mono'">&#x2195;</text>
      <text x="0" y="32" textAnchor="middle" fill="#7c3aed" fontSize="7" fontWeight="700" letterSpacing="1" fontFamily="'JetBrains Mono', monospace">{label}</text>
    </g>
  )
}

// --- Container/Pod card (nicer design) ---
function PodCard({ x, y, w, h, name, version, state: podState, color }: {
  x: number; y: number; w: number; h: number
  name: string; version: string; state: 'old' | 'updating' | 'new'; color: string
}) {
  const isUpdating = podState === 'updating'
  return (
    <g transform={`translate(${x},${y})`}>
      {/* Outer glow */}
      <rect width={w} height={h} rx="8" fill="none" stroke={color} strokeWidth="0.5" opacity="0.3"
        filter="url(#glow)" />

      {/* Card body */}
      <rect width={w} height={h} rx="8"
        fill={isUpdating ? 'rgba(245,158,11,0.05)' : `${color}08`}
        stroke={color}
        strokeWidth={1.2}
        strokeDasharray={isUpdating ? '4 4' : 'none'}
      >
        {isUpdating && <animate attributeName="stroke-dashoffset" from="0" to="16" dur="0.8s" repeatCount="indefinite" />}
      </rect>

      {/* Header bar */}
      <rect x="0" y="0" width={w} height="22" rx="8" fill={`${color}15`} />
      <rect x="0" y="14" width={w} height="8" fill={`${color}15`} />

      {/* Status LED */}
      <circle cx="12" cy="11" r="3.5" fill={color} opacity={isUpdating ? 0.4 : 0.8}>
        {isUpdating && <animate attributeName="opacity" values="0.2;0.8;0.2" dur="1s" repeatCount="indefinite" />}
      </circle>

      {/* Pod name */}
      <text x="22" y="14" fill={color} fontSize="9" fontWeight="700" fontFamily="'JetBrains Mono', monospace">
        {name}
      </text>

      {/* Version badge */}
      <g transform={`translate(${w / 2}, ${h - 16})`}>
        <rect x="-32" y="-9" width="64" height="18" rx="5"
          fill={isUpdating ? 'rgba(245,158,11,0.15)' : `${color}1a`}
          stroke={`${color}55`} strokeWidth="0.5"
        />
        <text textAnchor="middle" y="5" fill={isUpdating ? UPDATING_COLOR : color}
          fontSize="10" fontWeight="700" fontFamily="'JetBrains Mono', monospace">
          {isUpdating ? 'UPDATING' : version}
        </text>
      </g>

      {/* Bottom progress bar during update */}
      {isUpdating && (
        <g>
          <rect x="6" y={h - 4} width={w - 12} height="2" rx="1" fill="rgba(255,255,255,0.05)" />
          <rect x="6" y={h - 4} width={(w - 12) * 0.6} height="2" rx="1" fill={UPDATING_COLOR} opacity="0.6">
            <animate attributeName="width" values={`0;${w - 12};0`} dur="1.6s" repeatCount="indefinite" />
          </rect>
        </g>
      )}
    </g>
  )
}

// --- Environment box (Blue-Green) ---
function EnvBox({ x, y, w, h, label, color, version, status, active, deploying, progress }: {
  x: number; y: number; w: number; h: number
  label: string; color: string; version: string; status: string
  active: boolean; deploying?: boolean; progress?: number
}) {
  return (
    <g transform={`translate(${x},${y})`}>
      {/* Outer glow when active */}
      {active && <rect width={w} height={h} rx="10" fill="none" stroke={color} strokeWidth="1" opacity="0.2" filter="url(#glow-strong)" />}

      {/* Box */}
      <rect width={w} height={h} rx="10"
        fill={active ? `${color}0c` : `${color}04`}
        stroke={color}
        strokeWidth={active ? 1.5 : 0.8}
        opacity={active || deploying ? 1 : 0.5}
        strokeDasharray={deploying ? '4 4' : 'none'}
      >
        {deploying && <animate attributeName="stroke-dashoffset" from="0" to="16" dur="1s" repeatCount="indefinite" />}
      </rect>

      {/* Label badge */}
      <rect x="8" y="8" width="56" height="18" rx="4" fill={`${color}20`} />
      <text x="36" y="20" textAnchor="middle" fill={color} fontSize="9" fontWeight="700" letterSpacing="1" fontFamily="'JetBrains Mono', monospace">
        {label}
      </text>

      {/* Server icons */}
      {[0, 1, 2].map(j => {
        const sx = 14 + j * 58
        const sy = 36
        const serverActive = deploying ? (progress! > (j + 1) * 30) : (active || (!deploying && status !== 'STANDBY'))
        return (
          <g key={j} transform={`translate(${sx},${sy})`}>
            <rect width="42" height="50" rx="6"
              fill={serverActive ? `${color}0c` : `${color}04`}
              stroke={`${color}${serverActive ? '44' : '1a'}`}
              strokeWidth="0.8"
            />
            {/* Server bars */}
            <rect x="8" y="8" width="26" height="4" rx="1.5" fill={color} opacity={serverActive ? 0.5 : 0.12} />
            <rect x="8" y="15" width="26" height="4" rx="1.5" fill={color} opacity={serverActive ? 0.35 : 0.08} />
            <rect x="8" y="22" width="26" height="4" rx="1.5" fill={color} opacity={serverActive ? 0.25 : 0.06} />
            {/* Status LED */}
            <circle cx="21" cy="38" r="3" fill={color} opacity={serverActive ? 0.7 : 0.15}>
              {serverActive && active && <animate attributeName="opacity" values="0.5;0.9;0.5" dur="2s" repeatCount="indefinite" />}
            </circle>
          </g>
        )
      })}

      {/* Deploy progress bar */}
      {deploying && progress !== undefined && (
        <g transform={`translate(14, ${h - 18})`}>
          <rect width={w - 28} height="5" rx="2.5" fill="rgba(255,255,255,0.05)" />
          <rect width={(w - 28) * (progress / 100)} height="5" rx="2.5" fill={color} opacity="0.7" />
        </g>
      )}

      {/* Version + status */}
      <rect x={w / 2 - 40} y={h - 24} width="80" height="20" rx="5" fill={`${color}1a`} stroke={`${color}44`} strokeWidth="0.5" />
      <text x={w / 2} y={h - 10} textAnchor="middle" fill={active ? color : '#64748b'} fontSize="10" fontWeight="700" fontFamily="'JetBrains Mono', monospace">
        {version}
      </text>
    </g>
  )
}

// ============================================================
// RECREATE DIAGRAM (pods-based, matching rolling layout)
// ============================================================
function RecreateDiagram({ state }: DiagramProps) {
  const { phase, currentVersion, newVersion, downtimeSimSeconds } = state
  const isDown = phase === 'TERMINATING' || phase === 'DEPLOYING'
  const isComplete = phase === 'COMPLETE'

  const podW = 100
  const podH = 65

  // Same layout as rolling: 3 on top, 2 on bottom
  const row1Y = 250
  const row2Y = 340
  const startX1 = 300 - (3 * (podW + 12) - 12) / 2
  const startX2 = 300 - (2 * (podW + 12) - 12) / 2

  const podPositions = [
    ...[0, 1, 2].map((_, i) => ({ x: startX1 + i * (podW + 12), y: row1Y })),
    ...[0, 1].map((_, i) => ({ x: startX2 + i * (podW + 12), y: row2Y })),
  ]

  const podColor = isDown ? DOWN_COLOR : isComplete ? NEW_COLOR : OLD_COLOR

  return (
    <svg viewBox="0 0 600 460" className="w-full" style={{ maxHeight: '46vh' }} preserveAspectRatio="xMidYMid meet">
      <SharedDefs />
      <defs>
        <path id="rc-in" d="M300,46 L300,100" />
        {podPositions.map((pos, i) => (
          <path key={i} id={`rc-pod-${i}`}
            d={`M300,140 C300,${pos.y - 40} ${pos.x + podW / 2},${pos.y - 30} ${pos.x + podW / 2},${pos.y}`} />
        ))}
      </defs>

      {/* Connections */}
      <path d="M300,46 L300,100" stroke={LB_COLOR} strokeWidth="2" fill="none" opacity="0.5" />
      {podPositions.map((pos, i) => (
        <path key={i}
          d={`M300,140 C300,${pos.y - 40} ${pos.x + podW / 2},${pos.y - 30} ${pos.x + podW / 2},${pos.y}`}
          stroke={isDown ? DOWN_COLOR : podColor} strokeWidth={isDown ? 1 : 2} fill="none"
          opacity={isDown ? 0.15 : 0.35} strokeDasharray={isDown ? '3 3' : 'none'} />
      ))}

      {/* Particles */}
      <g filter="url(#glow)">
        {!isDown && (
          <>
            <ParticleTrail pathId="rc-in" color={LB_COLOR} count={3} duration={1.2} />
            {podPositions.map((_, i) => (
              <ParticleTrail key={i} pathId={`rc-pod-${i}`} color={podColor} count={2} duration={2.0} />
            ))}
          </>
        )}
      </g>

      {/* DOWNTIME banner */}
      {isDown && (
        <g transform="translate(300, 200)">
          <rect x="-70" y="-14" width="140" height="26" rx="6" fill="rgba(239,68,68,0.12)" stroke="rgba(239,68,68,0.5)" strokeWidth="0.8">
            <animate attributeName="opacity" values="0.5;1;0.5" dur="0.8s" repeatCount="indefinite" />
          </rect>
          <text textAnchor="middle" y="4" fontSize="9" fontWeight="700" fill="#ef4444" letterSpacing="2" fontFamily="'JetBrains Mono', monospace">
            {'\u26A0'} DOWNTIME {Math.floor(downtimeSimSeconds / 60)}m
          </text>
        </g>
      )}

      {/* Traffic source */}
      <TrafficSource x={300} y={30} />

      {/* LB */}
      <RouterNode x={300} y={120} />

      {/* Pods */}
      {podPositions.map((pos, i) => {
        const podState: InstanceState = isDown ? 'updating' : 'old'
        const displayVersion = isComplete ? newVersion : isDown ? (phase === 'TERMINATING' ? currentVersion : '...') : currentVersion
        return (
          <PodCard key={i} x={pos.x} y={pos.y} w={podW} h={podH}
            name={INSTANCE_NAMES[i]}
            version={displayVersion}
            state={isComplete ? 'new' : podState}
            color={isComplete ? NEW_COLOR : isDown ? DOWN_COLOR : OLD_COLOR}
          />
        )
      })}

      {/* Legend */}
      <g transform="translate(300, 425)">
        {[
          { color: OLD_COLOR, label: currentVersion },
          { color: NEW_COLOR, label: newVersion },
          ...(isDown ? [{ color: DOWN_COLOR, label: 'downtime' }] : []),
        ].map((item, i, arr) => {
          const totalW = arr.length * 80
          const sx = -totalW / 2 + i * 80
          return (
            <g key={i} transform={`translate(${sx},0)`}>
              <circle cx="6" cy="0" r="3" fill={item.color} />
              <text x="14" y="3" fill="#475569" fontSize="7" fontFamily="'JetBrains Mono', monospace">{item.label}</text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}

// ============================================================
// ROLLING DIAGRAM (vertical, pods in 2 rows)
// ============================================================
function RollingDiagram({ state }: DiagramProps) {
  const { instanceStates, phase, currentVersion, newVersion } = state
  // During BUILDING, show all pods as 'old' (no changes yet)
  const effectiveStates = phase === 'BUILDING'
    ? (Array(instanceStates.length).fill('old') as InstanceState[])
    : instanceStates

  const podW = 100
  const podH = 65

  // 2 rows: 3 on top, 2 on bottom
  const row1 = [0, 1, 2]
  const row2 = [3, 4]
  const row1Y = 250
  const row2Y = 340
  const startX1 = 300 - (3 * (podW + 12) - 12) / 2
  const startX2 = 300 - (2 * (podW + 12) - 12) / 2

  const podPositions = [
    ...row1.map((_, i) => ({ x: startX1 + i * (podW + 12), y: row1Y })),
    ...row2.map((_, i) => ({ x: startX2 + i * (podW + 12), y: row2Y })),
  ]

  return (
    <svg viewBox="0 0 600 460" className="w-full" style={{ maxHeight: '46vh' }} preserveAspectRatio="xMidYMid meet">
      <SharedDefs />
      <defs>
        <path id="rl-in" d="M300,46 L300,100" />
        {podPositions.map((pos, i) => (
          <path key={i} id={`rl-pod-${i}`}
            d={`M300,140 C300,${pos.y - 40} ${pos.x + podW / 2},${pos.y - 30} ${pos.x + podW / 2},${pos.y}`} />
        ))}
      </defs>

      {/* Connections */}
      <path d="M300,46 L300,100" stroke={LB_COLOR} strokeWidth="2" fill="none" opacity="0.5" />
      {podPositions.map((pos, i) => {
        const color = instanceColor(effectiveStates[i])
        const isUpd = effectiveStates[i] === 'updating'
        if (isUpd) return null // No connection line = no traffic to updating pod
        return (
          <path key={i}
            d={`M300,140 C300,${pos.y - 40} ${pos.x + podW / 2},${pos.y - 30} ${pos.x + podW / 2},${pos.y}`}
            stroke={color} strokeWidth={2} fill="none"
            opacity={0.35} />
        )
      })}

      {/* Particles */}
      <g filter="url(#glow)">
        <ParticleTrail pathId="rl-in" color={LB_COLOR} count={3} duration={1.2} />
        {podPositions.map((_, i) => {
          if (effectiveStates[i] === 'updating') return null
          return <ParticleTrail key={i} pathId={`rl-pod-${i}`} color={instanceColor(effectiveStates[i])} count={2} duration={2.0} />
        })}
      </g>

      {/* Traffic source */}
      <TrafficSource x={300} y={30} />

      {/* LB */}
      <RouterNode x={300} y={120} label="LOAD BALANCER" />

      {/* Pods */}
      {podPositions.map((pos, i) => (
        <PodCard key={i} x={pos.x} y={pos.y} w={podW} h={podH}
          name={INSTANCE_NAMES[i]}
          version={effectiveStates[i] === 'old' ? currentVersion : effectiveStates[i] === 'new' ? newVersion : '\u2026'}
          state={effectiveStates[i]}
          color={instanceColor(effectiveStates[i])}
        />
      ))}

      {/* Legend */}
      <g transform="translate(300, 425)">
        {[
          { color: OLD_COLOR, label: currentVersion },
          { color: NEW_COLOR, label: newVersion },
          ...(phase === 'ROLLING' ? [{ color: UPDATING_COLOR, label: 'updating' }] : []),
        ].map((item, i, arr) => {
          const totalW = arr.length * 80
          const sx = -totalW / 2 + i * 80
          return (
            <g key={i} transform={`translate(${sx},0)`}>
              <circle cx="6" cy="0" r="3" fill={item.color} />
              <text x="14" y="3" fill="#475569" fontSize="7" fontFamily="'JetBrains Mono', monospace">{item.label}</text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}

// ============================================================
// BLUE-GREEN DIAGRAM (vertical)
// ============================================================
function BlueGreenDiagram({ state }: DiagramProps) {
  const { phase, activeEnvironment, greenDeployProgress, currentVersion, newVersion } = state
  const isComplete = phase === 'COMPLETE'
  const isDeploying = phase === 'DEPLOYING'
  const isSwitching = phase === 'SWITCHING'
  const isGreenReady = phase === 'GREEN_READY'
  const isRollback = state.isRollback

  // Which environment is receiving traffic
  const blueActive = (() => {
    if (isRollback && isSwitching) return true   // rollback: switching back to blue
    if (activeEnvironment === 'blue' && !isSwitching) return true  // blue is live (IDLE, DEPLOYING, GREEN_READY, COMPLETE)
    return false
  })()
  const greenActive = (() => {
    if (isRollback) return false                  // rollback: green is losing traffic
    if (isSwitching) return true                  // normal: switching to green
    if (activeEnvironment === 'green' && isComplete) return true  // green is live at COMPLETE
    return false
  })()

  const deployingToGreen = isDeploying

  const envW = 200
  const envH = 110
  const blueX = 60
  const greenX = 340
  const envY = 230

  const targetX = blueActive ? blueX + envW / 2 : greenX + envW / 2

  return (
    <svg viewBox="0 0 600 420" className="w-full" style={{ maxHeight: '46vh' }} preserveAspectRatio="xMidYMid meet">
      <SharedDefs />
      <defs>
        <path id="bg-in" d="M300,46 L300,100" />
        <path id="bg-active" d={`M300,140 C300,180 ${targetX},200 ${targetX},${envY}`} />
      </defs>

      {/* Connections */}
      <path d="M300,46 L300,100" stroke={LB_COLOR} strokeWidth="2" fill="none" opacity="0.5" />

      {/* LB → Blue */}
      <path d={`M300,140 C300,180 ${blueX + envW / 2},200 ${blueX + envW / 2},${envY}`}
        stroke={OLD_COLOR} strokeWidth={blueActive ? 2.5 : 1} fill="none"
        opacity={blueActive ? 0.4 : 0.12} strokeDasharray={blueActive ? 'none' : '3 3'} />

      {/* LB → Green */}
      <path d={`M300,140 C300,180 ${greenX + envW / 2},200 ${greenX + envW / 2},${envY}`}
        stroke={NEW_COLOR} strokeWidth={greenActive ? 2.5 : 1} fill="none"
        opacity={greenActive ? 0.4 : 0.12} strokeDasharray={greenActive ? 'none' : '3 3'} />

      {/* Particles */}
      <g filter="url(#glow)">
        <ParticleTrail pathId="bg-in" color={LB_COLOR} count={3} duration={1.2} />
        {blueActive && <ParticleTrail pathId="bg-active" color={OLD_COLOR} count={5} duration={1.8} />}
        {greenActive && <ParticleTrail pathId="bg-active" color={NEW_COLOR} count={5} duration={1.8} />}
      </g>

      {/* Traffic source */}
      <TrafficSource x={300} y={30} />

      {/* LB with switch indicator */}
      <RouterNode x={300} y={120} />
      <g transform="translate(300,120)">
        <circle cx="22" cy={blueActive ? -6 : 6} r="4" fill={blueActive ? OLD_COLOR : NEW_COLOR} filter="url(#glow)" />
        <text x="0" y="44" textAnchor="middle" fill="#475569" fontSize="6" fontFamily="'JetBrains Mono', monospace">
          {'\u2192'} {blueActive ? 'BLUE' : 'GREEN'}
        </text>
      </g>

      {/* Blue Environment */}
      <EnvBox x={blueX} y={envY} w={envW} h={envH}
        label="BLUE" color={OLD_COLOR}
        version={isRollback ? newVersion : currentVersion}
        status={blueActive ? 'LIVE' : 'STANDBY'}
        active={blueActive}
        deploying={false}
        progress={undefined}
      />

      {/* Green Environment */}
      <EnvBox x={greenX} y={envY} w={envW} h={envH}
        label="GREEN" color={NEW_COLOR}
        version={deployingToGreen ? (isGreenReady ? newVersion : '...') : (isGreenReady || greenActive) ? newVersion : isRollback ? currentVersion : '\u2014'}
        status={greenActive ? 'LIVE' : deployingToGreen ? `${Math.round(greenDeployProgress)}%` : isGreenReady ? 'READY' : 'STANDBY'}
        active={greenActive || isGreenReady}
        deploying={deployingToGreen}
        progress={deployingToGreen ? greenDeployProgress : undefined}
      />

      {/* Ready badge */}
      {isGreenReady && (
        <g transform={`translate(${greenX + envW / 2}, ${envY - 12})`}>
          <rect x="-45" y="-9" width="90" height="16" rx="4" fill="rgba(34,197,94,0.12)" stroke="rgba(34,197,94,0.5)" strokeWidth="0.5">
            <animate attributeName="opacity" values="0.5;1;0.5" dur="1.5s" repeatCount="indefinite" />
          </rect>
          <text textAnchor="middle" y="3" fontSize="7" fontWeight="700" fill="#22c55e" letterSpacing="1" fontFamily="'JetBrains Mono', monospace">
            READY TO SWITCH
          </text>
        </g>
      )}
    </svg>
  )
}

// ============================================================
// CANARY DIAGRAM (vertical)
// ============================================================
function CanaryDiagram({ state }: DiagramProps) {
  const { phase, canaryPercent, canaryErrorRate, stableErrorRate, currentVersion, newVersion } = state
  const isDeployingCanary = phase === 'CANARY_DEPLOYING'
  const isActive = phase === 'CANARY_ACTIVE' || phase === 'PROMOTING'
  const isComplete = phase === 'COMPLETE'

  const stablePercent = isActive ? 100 - canaryPercent : isComplete ? 0 : 100
  const canaryPct = isActive ? canaryPercent : isComplete ? 100 : 0

  const stableX = 40
  const canaryX = 340
  const poolW = 220
  const poolH = 110
  const poolY = 250

  const stableCount = Math.max(1, Math.round(5 * (stablePercent / 100)))
  const canaryCount = Math.max(1, Math.round(5 * (canaryPct / 100)))

  const stableStroke = Math.max(1, 3 * (stablePercent / 100))
  const canaryStroke = Math.max(1, 3 * (canaryPct / 100))

  return (
    <svg viewBox="0 0 600 440" className="w-full" style={{ maxHeight: '46vh' }} preserveAspectRatio="xMidYMid meet">
      <SharedDefs />
      <defs>
        <path id="cn-in" d="M300,46 L300,105" />
        <path id="cn-stable" d={`M300,158 C300,198 ${stableX + poolW / 2},218 ${stableX + poolW / 2},${poolY}`} />
        <path id="cn-canary" d={`M300,158 C300,198 ${canaryX + poolW / 2},218 ${canaryX + poolW / 2},${poolY}`} />
      </defs>

      {/* Connections */}
      <path d="M300,46 L300,105" stroke={LB_COLOR} strokeWidth="2" fill="none" opacity="0.5" />

      <path d={`M300,158 C300,198 ${stableX + poolW / 2},218 ${stableX + poolW / 2},${poolY}`}
        stroke={OLD_COLOR} strokeWidth={stableStroke} fill="none" opacity={stablePercent > 0 ? 0.35 : 0.1} />

      <path d={`M300,158 C300,198 ${canaryX + poolW / 2},218 ${canaryX + poolW / 2},${poolY}`}
        stroke="#F6821F" strokeWidth={canaryStroke} fill="none"
        opacity={(isActive || isComplete) && canaryPct > 0 ? 0.35 : 0.08} strokeDasharray={(isActive || isComplete) && canaryPct > 0 ? 'none' : '3 3'} />

      {/* Particles — only after deploy completes and traffic is flowing */}
      <g filter="url(#glow)">
        <ParticleTrail pathId="cn-in" color={LB_COLOR} count={3} duration={1.2} />
        {stablePercent > 0 && <ParticleTrail pathId="cn-stable" color={OLD_COLOR} count={stableCount} duration={2.0} />}
        {canaryPct > 0 && isActive && <ParticleTrail pathId="cn-canary" color="#F6821F" count={canaryCount} duration={2.0} />}
      </g>

      {/* Traffic split labels */}
      {isActive && (
        <>
          <g transform={`translate(${stableX + poolW / 2 - 30}, 210)`}>
            <rect x="-18" y="-8" width="36" height="15" rx="4" fill="rgba(2,6,23,0.9)" stroke="rgba(59,130,246,0.35)" strokeWidth="0.5" />
            <text textAnchor="middle" y="4" fill={OLD_COLOR} fontSize="9" fontWeight="700" fontFamily="'JetBrains Mono', monospace">{stablePercent}%</text>
          </g>
          <g transform={`translate(${canaryX + poolW / 2 + 30}, 210)`}>
            <rect x="-18" y="-8" width="36" height="15" rx="4" fill="rgba(2,6,23,0.9)" stroke="rgba(246,130,31,0.35)" strokeWidth="0.5" />
            <text textAnchor="middle" y="4" fill="#F6821F" fontSize="9" fontWeight="700" fontFamily="'JetBrains Mono', monospace">{canaryPct}%</text>
          </g>
        </>
      )}

      {/* Traffic source */}
      <TrafficSource x={300} y={30} />

      {/* Load Balancer */}
      <RouterNode x={300} y={125} />

      {/* Stable pool */}
      <g transform={`translate(${stableX},${poolY})`}>
        <rect width={poolW} height={poolH} rx="10"
          fill={stablePercent > 0 ? 'rgba(59,130,246,0.06)' : 'rgba(59,130,246,0.02)'}
          stroke={OLD_COLOR} strokeWidth={stablePercent > 0 ? 1.2 : 0.6}
          opacity={stablePercent > 0 ? 1 : 0.4} />

        <rect x="8" y="6" width="52" height="16" rx="4" fill="rgba(59,130,246,0.18)" />
        <text x="34" y="18" textAnchor="middle" fill={OLD_COLOR} fontSize="8" fontWeight="700" letterSpacing="1" fontFamily="'JetBrains Mono', monospace">STABLE</text>

        {/* 4 server nodes */}
        {[0, 1, 2, 3].map(j => (
          <g key={j} transform={`translate(${10 + j * 52}, 30)`}>
            <rect width="40" height="42" rx="5" fill="rgba(59,130,246,0.05)" stroke={`${OLD_COLOR}33`} strokeWidth="0.6" />
            <rect x="8" y="6" width="24" height="3.5" rx="1" fill={OLD_COLOR} opacity="0.45" />
            <rect x="8" y="12" width="24" height="3.5" rx="1" fill={OLD_COLOR} opacity="0.3" />
            <rect x="8" y="18" width="24" height="3.5" rx="1" fill={OLD_COLOR} opacity="0.2" />
            <circle cx="20" cy="32" r="3" fill={OLD_COLOR} opacity="0.5" />
          </g>
        ))}

        <text x={poolW - 10} y={poolH - 6} textAnchor="end" fill="#64748b" fontSize="7" fontFamily="'JetBrains Mono', monospace">
          {isActive ? `err: ${stableErrorRate.toFixed(2)}%` : ''}
        </text>
        <rect x={poolW / 2 - 32} y={poolH - 22} width="64" height="18" rx="5" fill="rgba(59,130,246,0.15)" stroke="rgba(59,130,246,0.35)" strokeWidth="0.5" />
        <text x={poolW / 2} y={poolH - 9} textAnchor="middle" fill={OLD_COLOR} fontSize="10" fontWeight="700" fontFamily="'JetBrains Mono', monospace">
          {currentVersion}
        </text>
      </g>

      {/* Canary pool */}
      <g transform={`translate(${canaryX},${poolY})`}>
        <rect width={poolW} height={poolH} rx="10"
          fill={canaryPct > 0 ? 'rgba(246,130,31,0.06)' : 'rgba(246,130,31,0.02)'}
          stroke="#F6821F" strokeWidth={canaryPct > 0 ? 1.2 : 0.6}
          opacity={canaryPct > 0 ? 1 : 0.4}
          strokeDasharray={canaryPct === 0 ? '3 3' : 'none'} />

        <rect x="8" y="6" width="56" height="16" rx="4" fill="rgba(246,130,31,0.18)" />
        <text x="36" y="18" textAnchor="middle" fill="#F6821F" fontSize="8" fontWeight="700" letterSpacing="1" fontFamily="'JetBrains Mono', monospace">CANARY</text>

        {/* 1 canary server */}
        <g transform="translate(10, 30)">
          <rect width="40" height="42" rx="5" fill="rgba(246,130,31,0.06)" stroke="rgba(246,130,31,0.25)" strokeWidth="0.6" />
          <rect x="8" y="6" width="24" height="3.5" rx="1" fill="#F6821F" opacity="0.5" />
          <rect x="8" y="12" width="24" height="3.5" rx="1" fill="#F6821F" opacity="0.35" />
          <rect x="8" y="18" width="24" height="3.5" rx="1" fill="#F6821F" opacity="0.2" />
          <circle cx="20" cy="32" r="3" fill="#F6821F" opacity={canaryPct > 0 ? 0.8 : 0.2}>
            {canaryPct > 0 && <animate attributeName="opacity" values="0.4;0.9;0.4" dur="1.2s" repeatCount="indefinite" />}
          </circle>
        </g>

        {/* Error rate gauge */}
        {isActive && (
          <g transform="translate(60, 38)">
            <text x="0" y="8" fill="#94a3b8" fontSize="7" fontWeight="600" fontFamily="'JetBrains Mono', monospace">Error Rate</text>
            <rect x="0" y="14" width="140" height="6" rx="3" fill="rgba(255,255,255,0.05)" />
            <rect x="0" y="14" width={Math.min(140, canaryErrorRate * 35)} height="6" rx="3"
              fill={canaryErrorRate > 1 ? DOWN_COLOR : '#F6821F'} opacity="0.7" />
            <text x="0" y="30" fill="#F6821F" fontSize="8" fontWeight="700" fontFamily="'JetBrains Mono', monospace">
              {canaryErrorRate.toFixed(2)}%
            </text>
          </g>
        )}

        <rect x={poolW / 2 - 32} y={poolH - 22} width="64" height="18" rx="5" fill="rgba(246,130,31,0.15)" stroke="rgba(246,130,31,0.35)" strokeWidth="0.5" />
        <text x={poolW / 2} y={poolH - 9} textAnchor="middle" fill="#F6821F" fontSize="10" fontWeight="700" fontFamily="'JetBrains Mono', monospace">
          {isActive || isComplete ? newVersion : isDeployingCanary ? '...' : '\u2014'}
        </text>
      </g>
    </svg>
  )
}

// ============================================================
// PIPELINE STRIP (CI/CD → Registry → Deploy)
// ============================================================
function PipelineStrip({ state }: DiagramProps) {
  const { phase, strategy, newVersion, buildProgress, deployProgress, greenDeployProgress, rollingProgress, canaryPercent } = state
  const isIdle = phase === 'IDLE'
  const isComplete = phase === 'COMPLETE'
  const isBuilding = phase === 'BUILDING'
  const isActive = !isIdle && !isComplete

  // CI BUILD: buildProgress 0→50 maps to 0→100%
  // PUSH REGISTRY: buildProgress 50→100 maps to 0→100%
  // DEPLOY: strategy-specific progress after BUILDING completes
  const buildDone = buildProgress >= 50 || (!isBuilding && isActive) || isComplete
  const buildActive = isBuilding && buildProgress < 50
  const pushDone = buildProgress >= 100 || (!isBuilding && isActive) || isComplete
  const pushActive = isBuilding && buildProgress >= 50 && buildProgress < 100

  // DEPLOY step uses strategy-specific progress (only after BUILDING)
  let deployStepProgress = 0
  if (isComplete) {
    deployStepProgress = 100
  } else if (!isBuilding && isActive) {
    if (strategy === 'recreate') {
      if (phase === 'TERMINATING') deployStepProgress = deployProgress * 0.5
      else if (phase === 'DEPLOYING') deployStepProgress = 50 + deployProgress * 0.5
    } else if (strategy === 'rolling') {
      deployStepProgress = rollingProgress
    } else if (strategy === 'blue-green') {
      if (phase === 'DEPLOYING') deployStepProgress = greenDeployProgress * 0.7
      else if (phase === 'GREEN_READY') deployStepProgress = 80
      else if (phase === 'SWITCHING') deployStepProgress = 80 + deployProgress * 0.2
    } else if (strategy === 'canary') {
      if (phase === 'CANARY_DEPLOYING') deployStepProgress = state.canaryDeployProgress * 0.7
      else deployStepProgress = 70 + Math.min(30, canaryPercent * 0.3)
    }
  }
  const deployDone = isComplete
  const deployActive = isActive && !isBuilding && deployStepProgress < 100

  const steps = [
    { label: state.isRollback ? 'REGISTRY' : 'CI BUILD', done: buildDone, active: buildActive, color: '#38bdf8' },
    { label: state.isRollback ? 'PULL IMAGE' : 'PUSH REGISTRY', done: pushDone, active: pushActive, color: '#a78bfa' },
    { label: state.isRollback ? 'ROLLBACK' : 'DEPLOY', done: deployDone, active: deployActive, color: state.isRollback ? '#ef4444' : '#22c55e' },
  ]

  return (
    <div className="px-4 py-2 flex items-center gap-1.5" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      {steps.flatMap((step, i) => {
        const stepColor = step.done ? '#22c55e' : step.active ? step.color : '#334155'
        const els = [
          <div
            key={`step-${i}`}
            className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all"
            style={{
              borderColor: `${stepColor}44`,
              background: step.active ? `${stepColor}15` : step.done ? `${stepColor}0a` : 'transparent',
            }}
          >
            <div
              className="w-5 h-5 rounded-full flex items-center justify-center text-[8px] font-bold shrink-0"
              style={{
                background: step.done ? `${stepColor}33` : step.active ? `${stepColor}22` : 'rgba(255,255,255,0.05)',
                color: stepColor,
                boxShadow: step.active ? `0 0 8px ${stepColor}44` : 'none',
              }}
            >
              {step.done ? '\u2713' : i + 1}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-[7px] font-bold tracking-[0.15em] uppercase" style={{ color: stepColor }}>
                {step.label}
              </span>
              {(step.active || step.done) && (
                <span className="text-[7px] truncate" style={{ color: `${stepColor}99` }}>
                  {step.done ? newVersion : `${newVersion}...`}
                </span>
              )}
            </div>
            {step.active && (
              <div className="ml-auto w-1.5 h-1.5 rounded-full shrink-0 animate-pulse" style={{ background: stepColor }} />
            )}
          </div>,
        ]
        if (i < 2) {
          els.push(
            <div key={`arrow-${i}`} className="text-[10px] shrink-0" style={{ color: `${stepColor}66` }}>{'\u2192'}</div>,
          )
        }
        return els
      })}
    </div>
  )
}

// ============================================================
// DEPLOY LINES FROM PIPELINE TO CONTAINERS
// Animated lines from bottom of diagram going UP to pods
// ============================================================
function PipelineDeployLines({ state }: DiagramProps) {
  const { phase, strategy, deployProgress } = state
  // Show lines when strategy-specific deploy phase is active (after BUILDING)
  const isStrategyDeploying =
    (strategy === 'recreate' && phase === 'DEPLOYING') ||
    (strategy === 'rolling' && phase === 'ROLLING') ||
    (strategy === 'blue-green' && phase === 'DEPLOYING') ||
    (strategy === 'canary' && (phase === 'CANARY_DEPLOYING' || (phase === 'CANARY_ACTIVE' && state.isRollback)))

  if (!isStrategyDeploying) return null

  const podW = 100
  // Pod positions matching Recreate/Rolling layout
  const row1Y = 250
  const row2Y = 340
  const startX1 = 300 - (3 * (podW + 12) - 12) / 2
  const startX2 = 300 - (2 * (podW + 12) - 12) / 2
  const podPositions = [
    ...[0, 1, 2].map((_, i) => ({ x: startX1 + i * (podW + 12) + podW / 2, y: row1Y })),
    ...[0, 1].map((_, i) => ({ x: startX2 + i * (podW + 12) + podW / 2, y: row2Y })),
  ]

  // For blue-green/canary, use env box center positions instead
  let targets: { x: number; y: number }[]
  if (strategy === 'blue-green') {
    targets = [{ x: state.isRollback ? 160 : 440, y: 230 }] // Blue or Green env center
  } else if (strategy === 'canary') {
    targets = [{ x: 450, y: 250 }] // Canary pool center
  } else {
    // recreate/rolling — up to 5 pods, stagger by deploy progress
    targets = podPositions.filter((_, i) => {
      if (strategy === 'recreate') return deployProgress > i * 15
      return true // rolling shows for all
    })
  }

  return (
    <svg
      viewBox="0 0 600 500"
      className="absolute inset-0 w-full h-full pointer-events-none"
      preserveAspectRatio="xMidYMid meet"
      style={{ zIndex: 10 }}
    >
      <defs>
        <filter id="deploy-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {targets.map((target, i) => {
        const pathId = `pipeline-deploy-${i}`
        const fromY = 480
        const fromX = 300
        return (
          <g key={i} opacity="0.5">
            <defs>
              <path
                id={pathId}
                d={`M${fromX},${fromY} C${fromX},${fromY - 40} ${target.x},${target.y + 50} ${target.x},${target.y}`}
              />
            </defs>
            {/* Subtle dashed stroke */}
            <use href={`#${pathId}`} fill="none" stroke="#64748b" strokeWidth="1" opacity="0.35"
              strokeDasharray="6 5">
              <animate attributeName="stroke-dashoffset" from="22" to="0" dur="1.2s" repeatCount="indefinite" />
            </use>
            {/* Single small traveling dot */}
            <circle r="2.5" fill="#94a3b8" filter="url(#deploy-glow)" opacity="0.7">
              <animateMotion dur="2s" repeatCount="indefinite" rotate="auto" begin={`${i * 0.25}s`}>
                <mpath href={`#${pathId}`} />
              </animateMotion>
            </circle>
          </g>
        )
      })}
    </svg>
  )
}

// ============================================================
// MAIN ROUTER
// ============================================================
export default function DeploymentDiagram({ state }: DiagramProps) {
  return (
    <div className="relative">
      {state.strategy === 'recreate' && <RecreateDiagram state={state} />}
      {state.strategy === 'rolling' && <RollingDiagram state={state} />}
      {state.strategy === 'blue-green' && <BlueGreenDiagram state={state} />}
      {state.strategy === 'canary' && <CanaryDiagram state={state} />}
      <PipelineDeployLines state={state} />
      <PipelineStrip state={state} />
    </div>
  )
}
