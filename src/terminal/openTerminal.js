// Opens the site terminal from anywhere without threading props through pages.
const EVENT = "doaor:terminal";
export const openTerminal = () => window.dispatchEvent(new CustomEvent(EVENT));
export const onOpenTerminal = (listener) => {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
};
export const loadTerminal = () => import("../components/GatewayTerminal");
