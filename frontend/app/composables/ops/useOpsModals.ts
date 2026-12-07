// frontend/app/composables/ops/useOpsModals.ts

export function useOpsModals() {
  const isCommandPaletteOpen = useState<boolean>('ops_modal_command_palette_open', () => false)

  return {
    isCommandPaletteOpen,
  }
}
