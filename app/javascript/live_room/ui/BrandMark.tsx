/** The logo: five slats, the fourth tipped open (components.css colours it). Same drawing as brand_mark in design_helper.rb. */
const PATHS = ["M0 0h40v6.4H0z", "M0 8.4h40v6.4H0z", "M0 16.8h40v6.4H0z", "M0 28 40 21.6v5L0 33z", "M0 33.6h40V40H0z"]

export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="currentColor" className={`brand-mark ${className}`} aria-hidden="true" focusable="false">
      {PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
