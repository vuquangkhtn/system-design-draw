import { NODE_META, NODE_TYPE_LIST } from '../nodes/SystemNode'

const DRAG_TYPE = 'application/system-node'

export { DRAG_TYPE }

export function PalettePanel() {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {NODE_TYPE_LIST.map((type) => {
        const meta = NODE_META[type]
        const Icon = meta.icon
        return (
          <div
            key={type}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData(DRAG_TYPE, type)
              event.dataTransfer.effectAllowed = 'move'
            }}
            title={`Drag "${meta.label}" onto the canvas`}
            className="flex cursor-grab items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-[11px] text-zinc-300 transition-colors hover:border-zinc-600 hover:bg-zinc-800 active:cursor-grabbing"
          >
            <Icon size={13} style={{ color: meta.accent }} />
            <span className="truncate">{meta.label}</span>
          </div>
        )
      })}
    </div>
  )
}
