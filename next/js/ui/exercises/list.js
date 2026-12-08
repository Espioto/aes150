// Typed list (recall): "Name 3 of the 4 …" — commas or new lines.
import * as typed from "./typed.js?v=2.0.0-dev.3";
export function render(ctx) { return typed.render({ ...ctx, multiline: true, placeholder: `Type ${ctx.ex.data.need} — e.g. one, two, three` }); }
