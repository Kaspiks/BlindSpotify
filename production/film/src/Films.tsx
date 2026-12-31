import { Composition } from "remotion"
import { HowToPlay, SECONDS } from "./HowToPlay"
import { ImportPlaylist, IMPORT_SECONDS } from "./ImportPlaylist"
import { PlayACard } from "./PlayACard"
import { SlowDown } from "./SlowDown"

export const Films = () => (
  <>
    <Composition id="how-to-play" component={HowToPlay} width={1920} height={1080} fps={60} durationInFrames={Math.round(SECONDS * 60)} defaultProps={{ sound: undefined as string | undefined }} />
    <Composition id="how-to-play-tall" component={HowToPlay} width={1080} height={1920} fps={60} durationInFrames={Math.round(SECONDS * 60)} defaultProps={{ sound: undefined as string | undefined }} />
    <Composition id="import-playlist" component={ImportPlaylist} width={1920} height={1080} fps={60} durationInFrames={IMPORT_SECONDS * 60} defaultProps={{ sound: undefined as string | undefined, cover: false }} />
    <Composition id="import-playlist-tall" component={ImportPlaylist} width={1080} height={1920} fps={60} durationInFrames={IMPORT_SECONDS * 60} defaultProps={{ sound: undefined as string | undefined, cover: false }} />
    <Composition id="play-a-card" component={PlayACard} width={1920} height={1080} fps={60} durationInFrames={13 * 60} />
    <Composition id="slow-down" component={SlowDown} width={1920} height={1080} fps={60} durationInFrames={7 * 60} />
  </>
)
