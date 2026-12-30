import { Controller } from "@hotwired/stimulus"
import { buzz } from "controllers/fx/buzz"

// data-controller="haptics" data-action="click->haptics#play" data-haptics-kind-param="tap"
export default class extends Controller {
  play({ params }) {
    buzz(params.kind || "tap")
  }
}
