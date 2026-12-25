// Resolves once the browser has taken its first steps with WebGPU, which stop everything on the
// screen for a moment. On the main page they are taken in public/index.html already; whoever comes
// from another page of the site gets them here, before anything moves.
export function cardIsUp() {
  if (!window.doaorCard && navigator.gpu) window.doaorCard = navigator.gpu.requestAdapter().then((card) => card?.requestDevice()).then((device) => device?.destroy()).catch(() => {});
  return Promise.race([window.doaorCard, new Promise((done) => { window.setTimeout(done, 1500); })]);
}
