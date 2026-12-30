/** An icon from the sprite in vendor/assets/images/icons.svg, which the page layout prints. */
export function Icon({ name, className = "h-6 w-6" }: { name: string; className?: string }) {
  return (
    <svg className={`icon ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={`#${name}`} />
    </svg>
  )
}
