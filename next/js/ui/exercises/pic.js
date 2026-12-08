// Picture questions: picmc = image + multiple choice; pictyped = image + typed answer.
import * as mc from "./mc.js";
import * as typed from "./typed.js";
import { picture } from "./_util.js";
export function render(ctx) {
  if (ctx.ex.type === "picmc") return mc.render(ctx);
  ctx.root.append(picture(ctx.ex.data.img, ctx.ex.data.alt));
  return typed.render(ctx);
}
