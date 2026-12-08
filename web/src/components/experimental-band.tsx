/**
 * Experimental band (BR-35, KL-02, KL-04; ui-design.md 4.4, 4.5): one shadcn `Alert` with the fixed
 * catalogue title, shared by screens 03 and 04 (W-08). The description names the reference.
 */
import { FlaskConical } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FIXED_TEXT } from "@/lib/catalog";

export function ExperimentalBand({ children }: { children: React.ReactNode }) {
  return (
    <Alert data-testid="pita-eksperimental">
      <FlaskConical aria-hidden />
      <AlertTitle>{FIXED_TEXT.experimental}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
