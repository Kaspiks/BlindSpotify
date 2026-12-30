// @ts-expect-error plain JavaScript, shared with the Rails pages
import { buzz as shared } from "../../controllers/fx/buzz.js"

export type Buzz = "turn" | "steal" | "correct" | "wrong" | "card" | "tap"

export const buzz = shared as (kind: Buzz) => void
