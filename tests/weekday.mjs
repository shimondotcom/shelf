// Imported first by tests that send reminders: nothing goes out on Shabbat and holidays, so for
// them the clock starts on an ordinary Wednesday.
const Real = Date;
const shift = Real.now() - Real.parse('2026-12-23T10:00:00Z');
globalThis.Date = class extends Real {
  constructor(...args) { super(...(args.length ? args : [Real.now() - shift])); }
  static now() { return Real.now() - shift; }
};
