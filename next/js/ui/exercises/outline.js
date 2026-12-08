// Keyword outline (recall) for long answers: keywords are enough; judged on kp[].k.
import * as typed from "./typed.js";
export function render(ctx) { return typed.render({ ...ctx, multiline: true, placeholder: `${ctx.ex.data.need} point${ctx.ex.data.need > 1 ? "s" : ""}, a keyword or two each` }); }
