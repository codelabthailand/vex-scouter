"use client";

import { useMemo } from "react";
import { buildPredictModels } from "@/lib/predict";
import type { SchoolEventDetail } from "@/lib/school";
import type { MatchScopeValue } from "./match-parts";

/** MatchScope of one loaded event: names, ids, and win chances from all its matches. */
export function useEventScope(data: SchoolEventDetail | null | undefined): MatchScopeValue {
  return useMemo(
    () =>
      data
        ? {
            program: data.program,
            seasonId: data.seasonId,
            eventId: data.event.id,
            eventName: data.event.name,
            names: data.teamNames,
            predict: buildPredictModels(
              data.allMatches ?? [],
              data.program === "VIQRC",
              Object.fromEntries(data.rankings.map((r) => [String(r.teamId), r.avgPoints])),
            ),
          }
        : { names: {} },
    [data],
  );
}

/** Where an event's last answer is kept on the device (event screen and home share it). */
export const eventCacheKey = (eventId: number, track: string[]) => `vex-scout:school-event:${eventId}:${track.join(",")}`;
