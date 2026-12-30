import { Composition } from "remotion"
import { HowToPlay, SECONDS } from "./HowToPlay"
import { PlayACard, type PlayACardProps } from "./PlayACard"

export const playACard: PlayACardProps = {
  grab: 3.5, out: 4.7, seconds: 11.5,
  drums: [[655, 186], [1860, 276], [1882, 364], [645, 290]],
  blind: [[640, 165], [1858, 270], [1850, 790], [606, 775]]
}

export const Films = () => (
  <>
  <Composition id="how-to-play" component={HowToPlay} width={1920} height={1080} fps={60} durationInFrames={Math.round(SECONDS * 60)} defaultProps={{ sound: undefined as string | undefined }} />
  <Composition id="play-a-card" component={PlayACard} width={1920} height={1080} fps={60} durationInFrames={playACard.seconds * 60} defaultProps={playACard} calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.seconds * 60) })} />
  </>
)
