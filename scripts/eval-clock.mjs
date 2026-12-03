// Round 8: a fixed clock for evals only. Loaded with --import by the eval:round8
// script and by nothing else; the app never imports it. Every run starts at the
// same Monday morning. The clock moves at 1/60 speed, so "now" stays the same
// minute-ish for a whole run while still never standing still.

const RealDate = globalThis.Date;
const BASE = RealDate.parse(process.env.EVAL_NOW || "2026-12-07T15:00:00Z"); // Mon, Dec 7 2026
const started = RealDate.now();
const now = () => BASE + Math.floor((RealDate.now() - started) / 60);

globalThis.__realNow = () => RealDate.now();
globalThis.Date = new Proxy(RealDate, {
  construct: (T, args, target) => Reflect.construct(T, args.length ? args : [now()], target === globalThis.Date ? T : target),
  apply: () => new RealDate(now()).toString(),
  get: (T, key) => (key === "now" ? now : T[key]),
});
