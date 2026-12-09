"use client";
import { useEffect, useState } from "react";
import RegionBubbleMap, { type BubbleRegion } from "./RegionBubbleMap";
import { type Dataset, REGIONS, regionsOf } from "@/lib/catalogue";

// Where do the cohorts studied in the audited papers come from?
// Joins the audit's dataset-mention log (one row per paper, datasets_found =
// "ADNI; NACC" or "none") with the catalogue's `origin` countries.

interface Props {
  logUrl: string;   // dataset_scan_log.csv of ad-reproducibility-audit
  year: number;
}

interface MentionData {
  regions: BubbleRegion[];
  papersWithMention: number;
  papers: number;
  unknownNames: string[];   // names in the log that are no longer in the catalogue
}

/** Minimal CSV parser (quoted fields, commas and quotes inside quotes). */
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

function buildMentionData(rows: Record<string, string>[], catalogue: Dataset[]): MentionData {
  const byName = new Map(catalogue.map((d) => [d.name, d]));
  const papersByRegion = new Map<string, number>();
  const mentionsByDataset = new Map<string, number>();
  const unknown = new Set<string>();
  let papersWithMention = 0;

  for (const row of rows) {
    const names = (row.datasets_found ?? "").split(";").map((s) => s.trim()).filter((s) => s && s !== "none");
    if (names.length) papersWithMention++;
    const regionIds = new Set<string>();
    for (const name of names) {
      const ds = byName.get(name);
      if (!ds) { unknown.add(name); continue; }
      mentionsByDataset.set(ds.id, (mentionsByDataset.get(ds.id) ?? 0) + 1);
      regionsOf(ds).forEach((r) => regionIds.add(r.id));
    }
    regionIds.forEach((id) => papersByRegion.set(id, (papersByRegion.get(id) ?? 0) + 1));
  }

  const regions = REGIONS.filter((r) => papersByRegion.has(r.id)).map((r) => {
    const items = catalogue
      .filter((d) => mentionsByDataset.has(d.id) && regionsOf(d).some((x) => x.id === r.id))
      .sort((a, b) => mentionsByDataset.get(b.id)! - mentionsByDataset.get(a.id)! || a.name.localeCompare(b.name))
      .map((d) => {
        const n = mentionsByDataset.get(d.id)!;
        return { key: d.id, label: `${d.name} · ${n}`, title: `${d.full_name} · ${d.origin.join(", ")} · ${n} ${n === 1 ? "paper" : "papers"}` };
      });
    return { ...r, count: papersByRegion.get(r.id)!, items };
  });

  return { regions, papersWithMention, papers: rows.length, unknownNames: [...unknown].sort() };
}

export default function CohortMentionsMap({ logUrl, year }: Props) {
  const [data, setData] = useState<MentionData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const BASE = "/ad-diversity-website";

  useEffect(() => {
    Promise.all([
      fetch(logUrl).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }),
      fetch(`${BASE}/data/datasets.json`).then((r) => r.json() as Promise<Dataset[]>),
    ])
      .then(([csv, catalogue]) => setData(buildMentionData(parseCsv(csv), catalogue)))
      .catch(() => setError("The dataset-mention results could not be loaded."));
  }, [logUrl, BASE]);

  return (
    <RegionBubbleMap
      regions={data?.regions ?? null}
      error={error}
      legendTitle="Bubble size ∝ papers studying cohorts from the region"
      countLabel={(n) => (n === 1 ? "paper" : "papers")}
      detailSubtitle={(r) => `${r.count} ${r.count === 1 ? "paper mentions" : "papers mention"} at least one cohort recruited in this region (${year})`}
      detailHint={<>Number after each cohort: papers mentioning it. Cohort details in the{" "}
        <a href={`${BASE}/part2/datasets`} className="text-violet-400 underline">Dataset Catalogue</a>.</>}
      footer={data && <>
        {data.papersWithMention} of {data.papers} papers ({year}) mention at least one catalogue cohort outside their reference list.
        Each cohort is placed by its country of recruitment; a paper is counted once in every region its cohorts come from.
        {data.unknownNames.length > 0 && ` Not shown (no longer in the catalogue): ${data.unknownNames.join(", ")}.`}
      </>}
    />
  );
}
