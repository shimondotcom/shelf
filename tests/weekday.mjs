// Imported first by tests that send reminders: nothing goes out on Shabbat, so for them the
// clock runs as if today were the last Wednesday.
const Real = Date;
const now = Real.now();
const shift = ((new Real(now).getUTCDay() + 4) % 7) * 24 * 60 * 60 * 1000;
globalThis.Date = class extends Real {
  constructor(...args) { super(...(args.length ? args : [Real.now() - shift])); }
  static now() { return Real.now() - shift; }
};
