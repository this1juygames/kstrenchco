// Shared auth styling tokens for /login and /invite
// White background, 1px #fffb00 border + soft shadow, denim blue text/buttons, emerald tap flash
export const authStyles = {
  page: "min-h-dvh w-full bg-[rgb(255,255,255)] text-[#1E3A5F] p-4 sm:p-8 flex flex-col items-center sm:justify-center",
  card: "w-full max-w-[460px] flex-1 sm:flex-none flex flex-col justify-between bg-[rgb(255,255,255)] border border-[#fffb00] rounded-2xl p-6 sm:p-8 shadow-[0_8px_30px_rgba(30,58,95,0.08)]",
  topSection: "flex flex-col items-center text-center",
  brandStack:
    "flex flex-col items-center text-center w-full pb-5 mb-5 border-b border-[#D6E2EE]",
  brandIconBox:
    "w-11 h-11 rounded-xl bg-[#1560BD] text-white flex items-center justify-center shadow-xs mb-2.5",
  brandName:
    "text-xl font-extrabold tracking-tight text-[#1E3A5F] leading-tight",
  brandEyebrow:
    "text-[10px] font-bold uppercase tracking-[0.16em] text-[#1560BD] mt-1",
  heading: "text-2xl font-extrabold text-[#1560BD] tracking-tight",
  subheading: "text-sm font-bold text-[#1E3A5F] mt-3.5",
  middleSection: "w-full my-auto py-6 sm:my-6 sm:py-0",
  label: "block text-xs font-bold uppercase tracking-wide text-[#1E3A5F] mb-1.5",
  roleCardBase:
    "w-full text-left p-3.5 rounded-xl border transition-all duration-150 cursor-pointer",
  roleCardActive:
    "bg-[#F2F6FA] border-[#1560BD] ring-1 ring-[#1560BD]/20 text-[#1E3A5F]",
  roleCardIdle:
    "bg-[rgb(255,255,255)] border-[#D6E2EE] text-[#1E3A5F] hover:border-[#1560BD]/60 hover:bg-[#F2F6FA]/60",
  trackWrap:
    "rounded-xl border border-[#D6E2EE] bg-[#F2F6FA] p-3.5 space-y-2.5",
  trackBtnBase:
    "text-left p-2.5 rounded-lg border transition-all duration-150 cursor-pointer",
  trackBtnActive: "bg-[#1560BD] border-[#1560BD] text-white shadow-xs",
  trackBtnIdle:
    "bg-[rgb(255,255,255)] border-[#D6E2EE] text-[#1E3A5F] hover:border-[#1560BD]/60",
  inputWrap: "relative",
  inputIcon:
    "w-4 h-4 text-[#1560BD]/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none",
  input:
    "w-full min-h-[48px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] pl-10 pr-4 text-sm text-[#1E3A5F] placeholder-[#1E3A5F]/40 focus:outline-none focus:bg-white focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 transition",
  inputPassword:
    "w-full min-h-[48px] rounded-xl bg-[#F2F6FA] border border-[#D6E2EE] pl-10 pr-12 text-sm text-[#1E3A5F] placeholder-[#1E3A5F]/40 focus:outline-none focus:bg-white focus:border-[#1560BD] focus:ring-2 focus:ring-[#1560BD]/15 transition",
  eyeBtnBase:
    "absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg transition-all duration-150 cursor-pointer",
  eyeBtnIdle: "text-[#1E3A5F]/60 hover:text-[#1560BD] hover:bg-[#D6E2EE]/40",
  submitBtnBase:
    "w-full min-h-[50px] px-6 rounded-xl disabled:opacity-50 font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition-all duration-150 cursor-pointer",
  submitBtnIdle: "bg-[#1560BD] hover:bg-[#10468C] text-white",
  errorBanner:
    "mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs sm:text-sm font-medium text-red-800 flex items-start gap-2",
  successCard:
    "rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-3",
  secondaryBox: "mt-6 pt-5 border-t border-[#D6E2EE] space-y-2.5 text-center",
  secondaryTitle: "text-sm font-bold text-[#1E3A5F]",
  secondaryLinkBase:
    "w-full min-h-[46px] px-4 rounded-xl border text-sm font-bold flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer",
  secondaryLinkIdle:
    "bg-[#F2F6FA] hover:bg-[#E6EEF6] border-[#D6E2EE] hover:border-[#1560BD] text-[#1560BD]",
  bottomSection: "w-full pt-4 border-t border-[#D6E2EE] text-center",
  footerLinks:
    "flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-semibold",
  footerLinkBase:
    "inline-flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all duration-150 cursor-pointer",
  footerLinkIdle: "text-[#1E3A5F]/80 hover:text-[#1560BD]",
  flashSolid: "bg-emerald-500 text-white shadow-sm scale-[0.98]",
  flashSoft:
    "bg-emerald-500 border-emerald-600 text-white shadow-xs scale-[0.98]",
  flashSubtle: "bg-emerald-100 text-emerald-700 scale-[0.96]",
} as const;
