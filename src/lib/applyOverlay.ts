import type { DiagramDefinition, Note, Overlay } from '../types'

// Scenario-level edits (title/description + notes CRUD) merged on top of the
// definition. Components/edges keep their own overlay path in buildGraph.
export function applyDefinitionOverlay(
  definition: DiagramDefinition,
  overlay: Overlay,
): DiagramDefinition {
  const deletedNotes = new Set(overlay.noteDeletions)
  const notes: Note[] = definition.notes
    .filter((note) => !deletedNotes.has(note.id))
    .map((note) => {
      const update = overlay.noteUpdates[note.id]
      return update ? { ...note, ...update } : note
    })
    .concat(overlay.addedNotes)

  return {
    ...definition,
    title: overlay.definitionUpdates.title ?? definition.title,
    description: overlay.definitionUpdates.description ?? definition.description,
    notes,
  }
}
