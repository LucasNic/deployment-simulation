import { useDeployment } from './hooks/useDeployment'
import DeploymentDiagram from './components/simulation/DeploymentDiagram'
import MetricsBar from './components/simulation/MetricsGrid'
import TerminalLogs from './components/simulation/TerminalLogs'
import CommandPanel from './components/controls/ControlPanel'

function App() {
  const { state, controls } = useDeployment()

  return (
    <div
      className="bg-grid-mesh depth-radials min-h-screen flex flex-col"
      style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}
    >
      {/* -- HEADER -- */}
      <header className="relative z-10 flex items-center justify-between px-4 py-2 border-b border-white/5 bg-black/40 backdrop-blur-xl gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
          </span>
          <span className="text-[10px] text-green-400 font-semibold tracking-[0.2em] uppercase">Live</span>
          <div className="h-3 w-px bg-white/10" />
          <h1 className="text-sm font-bold tracking-tight text-white">
            Deployment <span className="text-cyan-400 text-glow-cyan">Simulation</span>
          </h1>
        </div>
        <MetricsBar state={state} />
      </header>

      {/* -- MAIN: Diagram on top, cockpit + telemetry below -- */}
      <main className="relative z-10 flex-1 flex flex-col overflow-y-auto">
        {/* Diagram */}
        <section className="w-full max-w-screen-xl mx-auto px-3 pt-3">
          <div className="rounded-2xl border border-white/10 border-t-white/15 bg-slate-950/40 backdrop-blur-2xl overflow-hidden">
            <DeploymentDiagram state={state} />
          </div>
        </section>

        {/* Cockpit + Telemetry */}
        <section className="w-full max-w-screen-xl mx-auto px-3 py-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Cockpit */}
            <div className="lg:col-span-7 rounded-2xl border border-white/10 border-t-white/15 bg-slate-950/40 backdrop-blur-2xl overflow-hidden">
              <CommandPanel
                state={state}
                onSetStrategy={controls.setStrategy}
                onSetBatchSize={controls.setBatchSize}
                onSetCanaryTarget={controls.setCanaryTarget}
                onSetAutoPromote={controls.setAutoPromote}
                onSetBgAutoPromote={controls.setBgAutoPromote}
                onDeploy={controls.deploy}
                onSwitchTraffic={controls.switchTraffic}
                onRollback={controls.rollback}
                onReset={controls.reset}
              />
            </div>

            {/* Telemetry */}
            <div className="lg:col-span-5 min-h-[220px] rounded-2xl border border-white/10 border-t-white/15 bg-slate-950/40 backdrop-blur-2xl overflow-hidden">
              <TerminalLogs logs={state.logs} onClear={controls.resetSimulation} />
            </div>
          </div>
        </section>
      </main>

      {/* -- FOOTER -- */}
      <footer className="relative z-10 px-6 py-1 border-t border-white/5 bg-black/20 text-center text-gray-600 text-[10px] tracking-wider">
        React 19 · Tailwind v4 ·{' '}
        <a href="https://lucasnicoloso.com" target="_blank" rel="noopener noreferrer"
           className="text-cyan-600 hover:text-cyan-400 transition">
          lucasnicoloso.com
        </a>
      </footer>
    </div>
  )
}

export default App
