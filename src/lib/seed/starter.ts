import { applyImport, type ImportSummary } from "@/lib/portability/import";
import { exportFileSchema } from "@/lib/portability/format";
import starter from "./starter-library.json";

/**
 * Loads the three original concepts (Postmark, Mossjar, Lantern Market) into an
 * account. Uses the normal import path, so running it twice never duplicates.
 */
export async function loadStarterLibrary(userId: string): Promise<ImportSummary> {
  const file = exportFileSchema.parse(starter);
  return applyImport(userId, file, "merge");
}
