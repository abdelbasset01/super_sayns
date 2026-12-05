import { BRAND_CONFIG } from '../../lib/api'

export default function BrandLockup({
  logoClassName = 'h-16 w-16',
  nameClassName = 'text-2xl',
  className = '',
}) {
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      <img
        src={BRAND_CONFIG.logoPath}
        alt={`Logo ${BRAND_CONFIG.universityName}`}
        className={`${logoClassName} object-contain`}
      />
      <p
        className={`mt-3 font-semibold leading-none tracking-tight text-[var(--color-text-primary)] ${nameClassName}`}
      >
        {BRAND_CONFIG.appName}
      </p>
      <p
        lang="ar"
        dir="rtl"
        className="mt-1 text-sm font-medium text-[var(--color-text-secondary)]"
      >
        {BRAND_CONFIG.appNameAr}
      </p>
      <p className="mt-2 text-[11px] text-[var(--color-text-muted)] sm:text-xs">
        {BRAND_CONFIG.universityName}
      </p>
    </div>
  )
}
