"use client";
import { useEffect, useState } from "react";
import RegionBubbleMap, { type BubbleRegion } from "./RegionBubbleMap";
import { type Dataset, groupByRegion } from "@/lib/catalogue";

interface MapData {
  regions: BubbleRegion[];
  total: number;
  unmapped: string[];
  last_updated: string | null;
}

// Builds the map from the catalogue (public/data/datasets.json).
function buildMapData(datasets: Dataset[]): MapData {
  const { regions, unmapped } = groupByRegion(datasets);
  const curatedDates = datasets.map((d) => d.curated_on).filter((v): v is string => !!v).sort();
  return {
    regions: regions.map((r) => ({
      ...r,
      count: r.datasets.length,
      items: r.datasets.map((ds) => ({ key: ds.id, label: ds.name, title: `${ds.full_name} · ${ds.origin.join(", ")}` })),
    })),
    total: datasets.length,
    unmapped,
    last_updated: curatedDates.at(-1) ?? null,
  };
}

export default function WorldMap() {
  const [mapData, setMapData] = useState<MapData | null>(null);
  const BASE = "/ad-diversity-website";

  useEffect(() => {
    fetch(`${BASE}/data/datasets.json`)
      .then((r) => r.json())
      .then((data: Dataset[]) => setMapData(buildMapData(data)));
  }, [BASE]);

  return (
    <RegionBubbleMap
      regions={mapData?.regions ?? null}
      legendTitle="Bubble size ∝ datasets available"
      countLabel={(n) => (n === 1 ? "dataset" : "datasets")}
      detailSubtitle={(r) => `${r.count} documented ${r.count === 1 ? "dataset" : "datasets"}`}
      detailHint={<>Click a bubble to explore datasets. Full details in the{" "}
        <a href={`${BASE}/part2/datasets`} className="text-violet-400 underline">Dataset Catalogue</a>.</>}
      footer={mapData && <>
        {mapData.total} datasets from the{" "}
        <a href={`${BASE}/part2/datasets`} className="underline">Dataset Catalogue</a>, placed by country of recruitment.
        A dataset recruiting in several regions is counted in each of them.
        {mapData.unmapped.length > 0 && ` Not shown (no region assigned): ${mapData.unmapped.join(", ")}.`}
        {mapData.last_updated && ` Last updated ${mapData.last_updated}.`}
      </>}
    />
  );
}
