import BrandLockup from './BrandLockup'

export default function SplashScreen() {
  return (
    <div
      className="splash-fade-in flex min-h-screen items-center justify-center bg-[var(--color-bg-app)] px-4"
      role="status"
      aria-live="polite"
    >
      <div>
        <BrandLockup logoClassName="h-20 w-20" nameClassName="text-3xl" />
        <span className="sr-only">Chargement de Qaa…</span>
      </div>
    </div>
  )
}
