import AgencySite from "./components/AgencySite";
import { getSiteContent } from "./lib/site-content-server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const content = await getSiteContent();
  return <AgencySite content={content} />;
}
