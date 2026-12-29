declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackLeadConversion() {
  window.dataLayer = window.dataLayer || [];
  if (window.gtag) {
    window.gtag("event", "generate_lead");
  } else {
    window.dataLayer.push(["event", "generate_lead"]);
  }
}
