import type { DesignPageProps } from "@/app/active-design-route";
import { readSelection } from "./choices";
import { LivingStudy } from "./living-study";
import "../../../globals.css";
import "./study.css";

export const metadata = {
  title: "Obývačka · Dvanásť návrhov steny pri terase",
  description:
    "Porovnaj dvanásť riešení od knižnice s lamelami cez okno v tvare mesiaca až po závesné kreslo. Poskladaj si vlastnú kombináciu v 3D.",
  openGraph: { title: "Obývačka · Štúdia steny pri terase", images: ["/studie/obyvacka/citanie-celok.webp"] },
};

export default async function LivingConceptsPage({ searchParams }: DesignPageProps) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") params.set(key, value);
  }
  return <LivingStudy initial={readSelection(params)} />;
}
