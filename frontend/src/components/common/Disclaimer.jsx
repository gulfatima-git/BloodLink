import { ShieldAlert } from 'lucide-react'

export const CLINICAL_DISCLAIMER =
  'Potential match only. BloodLink does not medically approve donors or guarantee compatibility. Hospital or blood-bank staff must verify screening and eligibility.'

export function Disclaimer({ compact = false }) {
  return (
    <div className="flex gap-3 rounded-lg border border-amber-700/30 bg-amber-500/10 p-3 text-sm" role="note">
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300" aria-hidden="true" />
      <p className={compact ? 'text-xs leading-5' : 'leading-5'}>{CLINICAL_DISCLAIMER}</p>
    </div>
  )
}
