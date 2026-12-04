export const reportStyles = {
  // Mobile field switcher tabs
  tabBar: 'grid grid-cols-3 gap-1.5 bg-slate-200/80 p-1.5 rounded-xl',
  tabBtnActive:
    'min-h-[46px] px-2.5 py-2 rounded-lg bg-white text-blue-700 font-extrabold text-xs shadow-xs flex items-center justify-center gap-1.5 transition',
  tabBtnIdle:
    'min-h-[46px] px-2.5 py-2 rounded-lg text-slate-600 hover:text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5 transition',

  // Form cards & inputs (large touch targets for field crews)
  formCard: 'bg-white border border-slate-200 rounded-xl p-4 sm:p-6 shadow-xs space-y-5',
  autoHeaderBox:
    'rounded-xl bg-blue-50/80 border border-blue-200 p-3.5 sm:p-4 space-y-2',
  autoBadge:
    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-600 text-white',
  sectionDivider: 'pt-4 border-t border-slate-200 space-y-3',
  sectionHeading: 'text-sm font-extrabold text-slate-900 uppercase tracking-wide flex items-center gap-2',
  label: 'block text-xs font-bold text-slate-700 mb-1',
  input:
    'w-full min-h-[48px] px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white',
  textarea:
    'w-full p-3.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white',

  // Tap-friendly YES / NO toggle buttons
  toggleGroup: 'grid grid-cols-2 gap-2',
  toggleYesActive:
    'min-h-[48px] rounded-xl bg-emerald-600 text-white font-extrabold text-xs border-2 border-emerald-700 shadow-xs transition',
  toggleNoActive:
    'min-h-[48px] rounded-xl bg-red-600 text-white font-extrabold text-xs border-2 border-red-700 shadow-xs transition',
  toggleIdle:
    'min-h-[48px] rounded-xl bg-slate-50 text-slate-700 font-bold text-xs border border-slate-300 active:bg-slate-100 transition',

  // Repeatable mobile row cards (Units & Employees)
  rowCard: 'rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3',
  addRowBtn:
    'w-full min-h-[46px] px-4 py-2.5 rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-blue-700 font-extrabold text-xs flex items-center justify-center gap-1.5 transition',
  removeRowBtn:
    'min-h-[36px] px-2.5 py-1 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-bold',

  // Slide-down Damage Photos bar & action dropdown
  slideDownShell:
    'rounded-xl border-2 border-amber-400 bg-amber-50/50 overflow-hidden transition-all',
  slideDownTrigger:
    'w-full min-h-[54px] px-4 py-3 bg-amber-400/25 hover:bg-amber-400/40 flex items-center justify-between gap-2 text-left transition',
  dropdownMenu:
    'mt-2 rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden divide-y divide-slate-100',
  dropdownItem:
    'w-full min-h-[52px] px-4 py-3 text-left text-sm font-bold text-slate-800 hover:bg-blue-50 active:bg-blue-100 flex items-center gap-3 cursor-pointer transition',

  // Job-isolated visual photo gallery
  galleryGrid: 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-2',
  galleryCard:
    'group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-2xs',
  galleryImg: 'w-full h-36 object-cover group-hover:opacity-95 transition',
  galleryCaption: 'p-2 bg-white text-[11px] font-semibold text-slate-700 truncate',

  // Primary action buttons
  submitDailyBtn:
    'w-full min-h-[52px] px-5 py-3 rounded-xl bg-blue-600 active:bg-blue-700 md:hover:bg-blue-700 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition',
  submitDamageBtn:
    'w-full min-h-[52px] px-5 py-3 rounded-xl bg-red-600 active:bg-red-700 md:hover:bg-red-700 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition',
  pdfBtn:
    'min-h-[42px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 transition',

  // Mandatory Photo Pop-Up Modal
  popupOverlay:
    'fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4',
  popupCard:
    'w-full max-w-md bg-white rounded-2xl border-4 border-red-600 p-6 shadow-2xl text-center space-y-4',
}
