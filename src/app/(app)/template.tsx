import { PageTransition } from "@/components/motion";

/** Remonté à chaque navigation : donne une entrée douce à chaque page. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
