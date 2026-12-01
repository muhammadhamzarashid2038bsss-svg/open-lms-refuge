import { notFound } from "next/navigation";
import { UiKitScreen } from "./ui-kit-screen";

// A design preview only. The public demo must not offer this page.
export default function UiKitPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <UiKitScreen />;
}
