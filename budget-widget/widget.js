// Monthly budget: a till slip holds what is left, the rows under it hold each category's goal.
// The ground turns red when the month's budget is broken.
const CATS = [
  { name: "Їжа", icon: "fork-knife" }, { name: "Житло", icon: "house" }, { name: "Транспорт", icon: "car" },
  { name: "Кафе", icon: "coffee" }, { name: "Інше", icon: "gift" },
];
const SHARES = [35, 25, 10, 15, 15]; // the first goals, in % of the budget
const SIGNS = { "UAH ₴": "₴", "EUR €": "€", "USD $": "$", "PLN zł": "zł", "GBP £": "£" };
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));

// from start.js, as they are
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const daysInMonth = (year, month) => partsOf(dayAt(year, month + 1, 0)).n;
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const share = (part, whole) => (!(whole > 0) || !(part > 0) ? 0 : part >= whole ? 100 : Math.min(Math.max(Math.round(part / whole * 100), 1), 99));

const P = (light, dark) => ({ light, dark });
const PAPER = P("#FFFFFF", "#0E1730"), INK = P("#111827", "#F3F4F6"), GRAY = P("#111827B3", "#F3F4F6B3");
const BLUE = P("#1B49CC", "#14338F"), RED = P("#B42318", "#7A1A12"), ALERT = P("#B42318", "#FF9C8F");
const WHITE = "#FFFFFF", SOFT = "#FFFFFFD9", YELLOW = "#FFD93B", KEY = "#FFFFFF2E";
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, lineLimit: 1, ...o });

const group = v => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, "\u00A0");
const short = v => (Math.abs(v) < 100000 ? group(v) : Math.abs(v) < 1e6 ? group(v / 1000) + "\u00A0тис." : (Math.round(v / 1e5) / 10 + "\u00A0млн").replace(".", ","));
const stepsOf = ctx => (settingsOf(ctx).currency === "UAH ₴" ? [10, 100, 1000] : [1, 10, 100]);

const read = ctx => {
  const { budget, currency } = settingsOf(ctx), sign = "\u00A0" + (SIGNS[currency] ?? "₴");
  const today = dayOf(ctx.now, ctx.timeZone), p = partsOf(today), days = daysInMonth(p.year, p.month), first = today - p.n + 1;
  const perDay = Array.from({ length: days }, (_, i) => ctx.state.log[first + i] ?? []);
  const cats = CATS.map((c, i) => {
    const spent = perDay.reduce((sum, d) => sum + (d[i] ?? 0), 0), pct = ctx.state.shares[i] ?? 0, goal = Math.round(budget * pct / 100);
    return { ...c, i, spent, pct, goal, left: goal - spent, over: spent > goal };
  });
  const spent = cats.reduce((sum, c) => sum + c.spent, 0), left = budget - spent, daysLeft = days - p.n + 1;
  return { budget, sign, cats, spent, left, over: left < 0, bad: cats.filter(c => c.over), used: share(spent, budget), daysLeft, n: p.n,
    perDay: perDay.map(d => d.reduce((a, b) => a + b, 0)), aDay: Math.max(0, Math.floor(left / daysLeft)) };
};
const money = (b, v) => short(v) + b.sign;

// PARTS
const slip = (w, h) => { // white paper with a torn lower edge
  const n = Math.round(w / 12), low = (h - 8) / h, d = [["M", 0, 0], ["L", 1, 0], ["L", 1, low]];
  for (let i = n; i > 0; i--) d.push(["L", (i - 0.5) / n, 1], ["L", (i - 1) / n, low]);
  return Path({ d: [...d, ["Z"]], fill: PAPER, width: w, height: h });
};
const bar = (b, w) => ZStack({ align: "leading", width: w, height: 10, clip: "capsule", label: "Частка витраченого", privacy: true },
  Rectangle({ fill: P("#11182726", "#F3F4F633"), width: w, height: 10 }),
  Rectangle({ fill: b.over ? ALERT : P("#1B49CC", "#7EA2FF"), width: Math.max(b.spent > 0 ? 6 : 0, w * Math.min(1, b.spent / b.budget)), height: 10, accentable: true }));
const total = (b, font) => VStack({ align: "leading", spacing: 2, ...LEFT },
  t(b.over ? "Понад бюджет" : "Залишилось", 15, b.over ? "semibold" : "regular", { color: b.over ? ALERT : GRAY, privacy: true }),
  t(group(Math.abs(b.left)) + b.sign, font, "bold", { color: b.over ? ALERT : INK, minScale: 0.6, contentTransition: "numericText", accentable: true, privacy: true, height: font * 1.2, ...LEFT }));
const note = (b, font = 13) => { // the one line under the value: an alarm if there is one
  const alarm = b.bad.length > 1 ? "Понад ціль: " + b.bad.length : b.bad.length ? "Понад: " + b.bad[0].name : b.used >= 80 ? "Витрачено " + b.used + "%" : null;
  return t(b.over || !alarm ? "з " + money(b, b.budget) : alarm, font, b.over || !alarm ? "regular" : "semibold", { color: b.over || !alarm ? GRAY : ALERT, minScale: 0.8, privacy: true, ...LEFT });
};
const key = (label, action, args, o = {}) => Button({ action, args, label: CATS[args.i].name + ", " + label }, t(label, 13, "semibold", { color: WHITE, height: 32, background: KEY, clip: "capsule", ...o }));
const undo = (ctx, o = {}) => Button({ action: "undo", hidden: !ctx.state.taps.length }, Icon("arrow-bend-up-left", { label: "Скасувати останнє", font: 17, color: INK, width: 32, height: 32, ...o }));

const row = (ctx, b, c, height, wide) => {
  const edit = ctx.state.edit, steps = stepsOf(ctx);
  const line = edit ? c.pct + "% бюджету" : c.over ? "Понад на " + money(b, -c.left) : short(c.spent) + " з " + money(b, c.goal);
  const part = Math.min(1, edit ? c.pct / 100 : c.goal > 0 ? c.spent / c.goal : c.spent > 0 ? 1 : 0), room = 148;
  const rest = c.over ? "−" + short(-c.left) : (c.left < 100000 ? "ще " : "") + short(c.left);
  return HStack({ spacing: 8, height, maxWidth: "infinity" },
    !wide ? VStack({ align: "leading", spacing: 4, width: room },
      HStack({ spacing: 6, width: room, frameAlign: "leading" }, t(c.name, 13, "semibold", { color: WHITE, fixedSize: true }),
        t(edit ? money(b, c.goal) : rest, 13, c.over && !edit ? "semibold" : "regular", { color: c.over && !edit ? YELLOW : SOFT, fixedSize: true, privacy: true })),
      ZStack({ align: "leading", width: room, height: 4, clip: "capsule", label: "Частка цілі", privacy: true }, Rectangle({ fill: "#FFFFFF40", width: room, height: 4 }),
        Rectangle({ fill: c.over && !edit ? YELLOW : WHITE, width: room * part, height: 4 })))
    : VStack({ align: "leading", spacing: 5, ...LEFT },
      t(edit ? c.name + " " + money(b, c.goal) : c.name, 13, "semibold", { color: WHITE }),
      t(line, 13, c.over && !edit ? "semibold" : "regular", { color: c.over && !edit ? YELLOW : SOFT, privacy: true })),
    edit
      ? [key("−5%", "goal", { i: c.i, by: -5 }, { width: 69 }), key("+5%", "goal", { i: c.i, by: 5 }, { width: 69 })]
      : steps.map((v, k) => key("+" + v, "add", { i: c.i, v }, { width: [38, 44, 48][k] })));
};
const rows = (ctx, b, height, wide) => List({ id: "goals", spacing: 0 }, b.cats.map(c => row(ctx, b, c, height, wide)));

const head = (ctx, b, w) => VStack({ align: "leading", spacing: 0, width: w, height: 100, frameAlign: "topLeading" },
  HStack({ align: "top", spacing: 8, height: 63 }, total(b, 34),
    undo(ctx),
    Button({ action: "toggleGoals" }, t(ctx.state.edit ? "Готово" : "Цілі", 13, "semibold", { color: INK, width: 68, height: 32, clip: "capsule", border: { color: P("#11182740", "#F3F4F640"), width: 1 } }))),
  HStack({ spacing: 8, height: 18, margin: { top: 2 } },
    t("Витрачено " + short(b.spent) + " з " + money(b, b.budget), 15, "regular", { color: GRAY, minScale: 0.8, privacy: true, ...LEFT }),
    t(b.over ? "ще " + b.daysLeft + " дн." : money(b, b.aDay) + "/день", 15, "semibold", { color: INK, fixedSize: true, privacy: true })),
  VStack({ margin: { top: 7 } }, bar(b, w)));

const history = (b, w, h) => { // the month by days
  const most = Math.max(1, ...b.perDay), step = w / b.perDay.length, thick = Math.floor(step * 0.6);
  const facts = [["Сьогодні", money(b, b.perDay[b.n - 1])], ["На день", money(b, b.aDay)], ["Лишилось", b.daysLeft + " дн."]];
  return VStack({ align: "leading", spacing: 0, width: w, height: h },
    HStack({ spacing: 8, height: 44 }, facts.map(([name, value]) => VStack({ align: "leading", spacing: 4, ...LEFT },
      t(name, 13, "regular", { color: SOFT }), t(value, 15, "semibold", { color: WHITE, privacy: true })))),
    Spacer({ minLength: 0 }),
    HStack({ align: "bottom", spacing: 0, width: w, height: h - 78, label: "Витрати за днями місяця" }, b.perDay.map((v, i) =>
      ZStack({ align: "bottom", width: step, height: h - 78, frameAlign: "bottom" }, Capsule({ privacy: true, fill: i === b.n - 1 ? YELLOW : v > 0 ? WHITE : "#FFFFFF59", width: thick, height: Math.max(thick, v / most * (h - 78)) })))),
    HStack({ height: 18, margin: { top: 4 } }, t("1", 13, "regular", { color: SOFT, ...LEFT }), t(b.perDay.length, 13, "regular", { color: SOFT })));
};

widget = {
  layout: 2,
  settings: {
    budget: { title: "Бюджет", type: "number", min: 100, max: 5000000, step: 1, default: 20000 },
    currency: { title: "Валюта", type: "list", choices: Object.keys(SIGNS), default: "UAH ₴" },
  },
  initialState: { log: {}, taps: [], shares: SHARES, edit: false },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    add(ctx, { i, v }) {
      const s = ctx.state, day = dayOf(ctx.now, ctx.timeZone), sums = CATS.map((_, k) => s.log[day]?.[k] ?? 0);
      sums[i] += v;
      s.log = Object.fromEntries(Object.entries({ ...s.log, [day]: sums }).filter(([d]) => +d > day - 62));
      s.taps = [...s.taps, [day, i, v]].slice(-20);
    },
    undo(ctx) {
      const s = ctx.state, last = s.taps[s.taps.length - 1];
      if (!last) return;
      const [day, i, v] = last;
      if (s.log[day]) s.log[day][i] = Math.max(0, s.log[day][i] - v);
      s.taps = s.taps.slice(0, -1);
    },
    toggleGoals(ctx) { ctx.state.edit = !ctx.state.edit; },
    goal(ctx, { i, by }) { ctx.state.shares[i] = Math.min(100, Math.max(0, ctx.state.shares[i] + by)); },
  },
  leftOut: { small: ["toggleGoals", "goal"], medium: ["toggleGoals", "goal"] },
  render(ctx) {
    const b = read(ctx), W = ctx.width, H = ctx.height, f = ctx.family, ground = b.over ? RED : BLUE, w = W - 40, xl = f === "extraLarge", mid = stepsOf(ctx)[1];
    const root = { fullBleed: true, padding: 0, align: "topLeading", containerBackground: { linear: [ground, ground] }, tint: WHITE, color: WHITE, frameAlign: "topLeading", ...FULL };
    if (f === "small") return ZStack(root, slip(W, 106),
      VStack({ align: "leading", spacing: 0, width: W, height: H, padding: { top: 18, horizontal: 16, bottom: 16 } },
        VStack({ align: "leading", spacing: 2, padding: { horizontal: 4 }, ...LEFT }, total(b, 28), note(b)),
        Spacer({ minLength: 0 }),
        HStack({ spacing: 8, height: 36 },
          Button({ action: "add", args: { i: 0, v: mid }, maxWidth: "infinity" }, t("Їжа +" + mid, 15, "semibold", { color: ground, background: WHITE, height: 36, clip: "capsule", maxWidth: "infinity" })),
          undo(ctx, { color: WHITE, width: 36, height: 36, background: KEY, clip: "circle" }))));
    if (f === "medium") return ZStack(root, slip(150, 150),
      HStack({ align: "top", spacing: 28, width: W, height: H, padding: { leading: 20, trailing: 16, top: 16, bottom: 20 } },
        VStack({ align: "leading", spacing: 0, width: 118, height: H - 36, padding: { top: 2 } }, total(b, 28), VStack({ margin: { top: 2 }, ...LEFT }, note(b, 15)),
          Spacer({ minLength: 0 }), HStack({ spacing: 8, height: 32 }, bar(b, 78), undo(ctx))),
        List({ id: "goals", spacing: 0 }, Header({ height: 32 }, t("Цілі", 15, "semibold", { color: WHITE, minScale: 0.8, ...LEFT })),
          b.cats.map(c => HStack({ spacing: 8, height: (H - 68) / 2, maxWidth: "infinity" },
            VStack({ align: "leading", spacing: 4, ...LEFT }, t(c.name, 13, "semibold", { color: WHITE }),
              t(c.over ? "Понад " + short(-c.left) : "ще " + money(b, c.left), 13, c.over ? "semibold" : "regular", { color: c.over ? YELLOW : SOFT, privacy: true })),
            key("+" + mid, "add", { i: c.i, v: mid }, { width: 56 }))))));
    if (f === "extraWide") { const half = (W - 72) / 2;
      return ZStack(root, slip(half + 36, 136),
        HStack({ align: "top", spacing: 32, width: W, height: H, padding: 20 },
          VStack({ align: "leading", spacing: 0, width: half, height: H - 40 }, head(ctx, b, half), Spacer({ minLength: 0 }), history(b, half, 186)),
          VStack({ width: half, height: H - 40 }, rows(ctx, b, (H - 40) / 5, true)))); }
    return ZStack(root, slip(W, 136),
      VStack({ align: "leading", spacing: 0, width: W, height: H, padding: { top: 20, horizontal: 20, bottom: 18 } },
        head(ctx, b, w), VStack({ margin: { top: 20 }, height: xl ? 280 : 200, width: w }, rows(ctx, b, xl ? 56 : 40, xl)),
        xl ? [Spacer({ minLength: 0 }), history(b, w, 108)] : null));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const b = read(ctx); return Gauge({ value: Math.min(b.spent, b.budget), max: b.budget, valueLabel: b.over ? "!" : b.used + "%", label: "Витрачено", style: "circularCapacity", privacy: true }); },
    rectangular: ctx => { const b = read(ctx); return VStack({ align: "leading", spacing: 0, ...LEFT },
      t(b.over ? "Понад бюджет" : b.bad.length ? "Понад ціль: " + b.bad.length : "Залишилось", 15, "semibold", { privacy: true }),
      t(money(b, Math.abs(b.left)), 15, "regular", { minScale: 0.6, privacy: true }),
      Progress({ value: Math.min(b.spent, b.budget), total: b.budget, privacy: true })); },
    inline: ctx => { const b = read(ctx); return Text((b.over ? "Понад " : "Лишилось ") + money(b, Math.abs(b.left)), { privacy: true }); },
  },
  control: ctx => { const b = read(ctx), v = stepsOf(ctx)[1]; return { title: "Їжа +" + v, value: (b.over ? "−" : "Ще ") + money(b, Math.abs(b.left)), icon: "fork-knife", action: "add", args: { i: 0, v }, privacy: true }; },
};
