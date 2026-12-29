import AgencySite from "./components/AgencySite";
import { getSiteContent } from "./lib/site-content-server";
import Script from "next/script";

export const dynamic = "force-dynamic";

export default async function Home() {
  const content = await getSiteContent();
  return (
    <>
      <Script src="/gtm-bootstrap.js" strategy="afterInteractive" />
      <noscript>
        <iframe
          src="https://www.googletagmanager.com/ns.html?id=GTM-N8X6PVTK"
          height="0"
          width="0"
          style={{ display: "none", visibility: "hidden" }}
          title="Google Tag Manager"
        />
      </noscript>
      <AgencySite content={content} />
    </>
  );
}
