// frontend/app/composables/ops/useOpsModals.ts

export interface QuickPeekPayload {
  type: 'order' | 'product' | 'customer'
  id: string
  title: string
  subtitle: string
  details: { label: string; value: string }[]
  tags?: string[]
}

export function useOpsModals() {
  const is2FaOpen = useState<boolean>('ops_modal_2fa_open', () => false)
  const isSessionsOpen = useState<boolean>('ops_modal_sessions_open', () => false)
  const isAuditOpen = useState<boolean>('ops_modal_audit_open', () => false)
  const isCommandPaletteOpen = useState<boolean>('ops_modal_command_palette_open', () => false)
  const isMatrixOpen = useState<boolean>('ops_modal_matrix_open', () => false)
  const isTransferOpen = useState<boolean>('ops_modal_transfer_open', () => false)
  const isPackingScanOpen = useState<boolean>('ops_modal_packing_scan_open', () => false)
  const isRmaOpen = useState<boolean>('ops_modal_rma_open', () => false)
  const isSpreadsheetOpen = useState<boolean>('ops_modal_spreadsheet_open', () => false)
  const isConflictBannerVisible = useState<boolean>('ops_modal_conflict_banner_visible', () => false)
  const isQuickPeekOpen = useState<boolean>('ops_modal_quick_peek_open', () => false)
  const quickPeekData = useState<QuickPeekPayload | null>('ops_modal_quick_peek_data', () => null)

  const openQuickPeek = (data: QuickPeekPayload) => {
    quickPeekData.value = data
    isQuickPeekOpen.value = true
  }

  const closeQuickPeek = () => {
    isQuickPeekOpen.value = false
    quickPeekData.value = null
  }

  return {
    is2FaOpen,
    isSessionsOpen,
    isAuditOpen,
    isCommandPaletteOpen,
    isMatrixOpen,
    isTransferOpen,
    isPackingScanOpen,
    isRmaOpen,
    isSpreadsheetOpen,
    isConflictBannerVisible,
    isQuickPeekOpen,
    quickPeekData,
    openQuickPeek,
    closeQuickPeek,
  }
}
