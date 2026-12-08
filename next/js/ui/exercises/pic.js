// Picture questions: picmc = image + multiple choice; pictyped = image + typed answer.
import * as mc from "./mc.js?v=2.0.0-dev.2";
import * as typed from "./typed.js?v=2.0.0-dev.2";
import { picture } from "./_util.js?v=2.0.0-dev.2";
export function render(ctx) {
  if (ctx.ex.type === "picmc") return mc.render(ctx);
  ctx.root.append(picture(ctx.ex.data.img, ctx.ex.data.alt));
  return typed.render(ctx);
}
