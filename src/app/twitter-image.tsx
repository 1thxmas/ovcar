import OpenGraphImage from "./opengraph-image";
import { sl } from "@/messages/sl";

// Same 1200×630 card as the Open Graph image. Config is declared here, not re-exported,
// so Next can read it statically.
export const alt = sl.og.alt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return OpenGraphImage();
}
