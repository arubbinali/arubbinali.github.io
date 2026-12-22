// Roots of a real polynomial (highest power first) by Durand-Kerner,
// standing in for numpy.roots in the original Python.
export function polynomialRoots(coefficients) {
  const [lead, ...rest] = coefficients;
  if (!lead) throw new Error("The first value can't be 0");
  const monic = rest.map((value) => value / lead);
  const degree = monic.length;
  const radius = 1 + Math.max(...monic.map(Math.abs));
  let roots = Array.from({ length: degree }, (_, index) => {
    const angle = (2 * Math.PI * index) / degree + 0.4;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  const times = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
  for (let step = 0; step < 2000; step += 1) {
    let shift = 0;
    const previous = roots;
    roots = previous.reduce((next, root, index) => {
      let value = [1, 0];
      monic.forEach((coefficient) => { value = times(value, root); value = [value[0] + coefficient, value[1]]; });
      let divisor = [1, 0];
      previous.forEach((_, other) => {
        if (other === index) return;
        const against = other < index ? next[other] : previous[other];
        divisor = times(divisor, [root[0] - against[0], root[1] - against[1]]);
      });
      const size = divisor[0] ** 2 + divisor[1] ** 2 || 1e-300;
      const delta = [(value[0] * divisor[0] + value[1] * divisor[1]) / size, (value[1] * divisor[0] - value[0] * divisor[1]) / size];
      shift = Math.max(shift, Math.hypot(...delta));
      next.push([root[0] - delta[0], root[1] - delta[1]]);
      return next;
    }, []);
    if (shift < 1e-14 * radius) break;
  }
  return roots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

export function formatRoot([real, imaginary]) {
  const round = (value) => { const rounded = Math.round(value * 1000) / 1000; return rounded === 0 ? 0 : rounded; };
  const r = round(real);
  const i = round(imaginary);
  if (!i) return String(r);
  const unit = Math.abs(i) === 1 ? "i" : `${Math.abs(i)}i`;
  if (!r) return i < 0 ? `-${unit}` : unit;
  return `${r} ${i < 0 ? "-" : "+"} ${unit}`;
}
