import type { DiagramDefinition } from '../types'
import { evaluateCondition, type StateValues } from '../lib/evaluate'

export function ScenarioPanel({ definition, state }: { definition: DiagramDefinition; state: StateValues }) {
  const passed = definition.notes.filter((note) => evaluateCondition(note.condition, state))
  const next = definition.notes.find((note) => !evaluateCondition(note.condition, state))

  return (
    <section>
      <h2 className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">Scenario</h2>
      <p className="text-[11px] leading-relaxed text-zinc-400">{definition.description}</p>

      {passed.length > 0 && (
        <div className="mt-2.5 space-y-1.5">
          {passed.map((note, i) => (
            <div
              key={note.id}
              className={`rounded-md border px-2 py-1.5 text-[11px] leading-relaxed ${
                i === passed.length - 1
                  ? 'border-sky-900 bg-sky-950/50 text-sky-200'
                  : 'border-zinc-800 bg-zinc-900/60 text-zinc-500'
              }`}
            >
              <span className="mr-1">{i === passed.length - 1 ? '💡' : '✓'}</span>
              {note.text}
            </div>
          ))}
        </div>
      )}

      {next && (
        <div className="mt-2 text-[10px] italic leading-relaxed text-zinc-600">
          Next: {next.text}
        </div>
      )}
    </section>
  )
}
