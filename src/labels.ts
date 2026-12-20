export interface PanelLabel {
  jobNumber: string;
  panel: string;
}

// Panel labels carry a Data Matrix code shaped `<Job Number>---<Panel>[-...]`:
//   126-0361-TB---C01      -> job 126-0361-TB,  panel C01
//   126-0447-ST-B---W03-1  -> job 126-0447-ST-B, panel W03
// The job is everything before the `---` run (kept exactly as printed, even
// when the label is missing a digit, like ST-B for ST-B1 — that's fixed
// elsewhere), and the panel is the text after it up to the next dash.
// Some labels use a single dash instead: `126-0343-TB-A-W01[-n]`. Then the
// panel is the last part shaped like letters + digits (W01, C200), and the
// job is everything before it (it must start like a job, e.g. 126-0343-).
// Returns null for anything that doesn't look like a panel label.
export function parsePanelLabel(raw: string): PanelLabel | null {
  const text = raw.trim();
  const match =
    /^(.+?)-{3,}([^-\s]+)/.exec(text) ??
    /^(\d{2,3}-\d{4}-.+?)-([A-Za-z]+\d+)(?:-\d+)?$/.exec(text);
  if (!match) return null;

  const jobNumber = match[1].trim();
  const panel = match[2].trim();
  if (!jobNumber || !panel) return null;

  return { jobNumber, panel };
}
