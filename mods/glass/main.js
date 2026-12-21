// Carries the Glass layout's UI font: Herdr loads the .ttf files in this mod's fonts/ folder
// (Plus Jakarta Sans, SIL OFL 1.1, see fonts/OFL.txt). Draws nothing.
import { View, div } from "gpui-kit";

export default class Glass extends View {
  render() {
    return div();
  }
}
