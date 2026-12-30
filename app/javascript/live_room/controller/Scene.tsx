/** The stage behind the screen: a still of the TV's stage. The phase decides which one and how much of it shows (phone.css). */
export function Scene() {
  return (
    <div className="scene" aria-hidden="true">
      <span className="scene-stage" />
      <span className="scene-glow" />
    </div>
  )
}
