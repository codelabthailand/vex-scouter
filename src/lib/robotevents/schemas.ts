import { z } from "zod";

export const LocationSchema = z
  .object({
    city: z.string().nullable().optional(),
    region: z.string().nullable().optional(),
    country: z.string().nullable().optional(),
  })
  .nullable()
  .optional();

export const TeamSchema = z.object({
  id: z.number(),
  number: z.string(),
  team_name: z.string().nullable().optional(),
  organization: z.string().nullable().optional(),
  location: LocationSchema,
  grade: z.string().nullable().optional(),
  registered: z.boolean().nullable().optional(),
});
export type Team = z.infer<typeof TeamSchema>;

/** Lists with gaps arrive as { "1": … } instead of […]. */
const list = <T extends z.ZodTypeAny>(item: T) =>
  z.preprocess((v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.values(v) : v), z.array(item));

export const AwardSchema = z.object({
  id: z.number(),
  title: z.string(),
  event: z.object({ id: z.number(), name: z.string() }).nullable().optional(),
  qualifications: list(z.string()).optional(),
  /** Display order at the event (1 = top award). */
  order: z.number().nullable().optional(),
  teamWinners: list(
    z.object({
      // An award of the whole event comes as { id: null, name: null }.
      division: z.object({ id: z.number().nullable(), name: z.string().nullable().optional() }).nullable().optional(),
      team: z.object({ id: z.number(), name: z.string().optional() }),
    }),
  ).optional(),
  individualWinners: list(z.string()).optional(),
});
export type Award = z.infer<typeof AwardSchema>;

export const SkillSchema = z.object({
  id: z.number(),
  type: z.union([z.enum(["driver", "programming"]), z.string()]),
  score: z.number(),
  attempts: z.number().nullable().optional(),
  rank: z.number().nullable().optional(),
  team: z.object({ id: z.number(), name: z.string().optional() }),
  event: z.object({ id: z.number(), name: z.string() }).nullable().optional(),
  season: z.object({ id: z.number(), name: z.string().optional() }).nullable().optional(),
});
export type Skill = z.infer<typeof SkillSchema>;

export const EventLocationSchema = z
  .object({
    venue: z.string().nullable().optional(),
    city: z.string().nullable().optional(),
    region: z.string().nullable().optional(),
    country: z.string().nullable().optional(),
  })
  .nullable()
  .optional();

export const DivisionSchema = z.object({
  id: z.number(),
  name: z.string(),
  order: z.number().optional(),
});
export type Division = z.infer<typeof DivisionSchema>;

export const EventRefSchema = z.object({
  id: z.number(),
  sku: z.string().nullable().optional(),
  name: z.string(),
  start: z.string().nullable().optional(),
  end: z.string().nullable().optional(),
  level: z.string().nullable().optional(),
  season: z
    .object({ id: z.number(), name: z.string().optional() })
    .nullable()
    .optional(),
  program: z
    .object({ id: z.number(), code: z.string().optional() })
    .nullable()
    .optional(),
  location: EventLocationSchema,
  ongoing: z.boolean().optional(),
  divisions: z.array(DivisionSchema).optional(),
});
export type EventRef = z.infer<typeof EventRefSchema>;

export const RankingSchema = z.object({
  id: z.number(),
  team: z.object({ id: z.number(), name: z.string().optional().nullable() }),
  event: z.object({ id: z.number(), name: z.string().optional() }).nullable().optional(),
  division: z
    .object({ id: z.number(), name: z.string().optional() })
    .nullable()
    .optional(),
  rank: z.number(),
  wins: z.number().optional(),
  losses: z.number().optional(),
  ties: z.number().optional(),
  wp: z.number().nullable().optional(),
  ap: z.number().nullable().optional(),
  sp: z.number().nullable().optional(),
  awp: z.number().nullable().optional(),
  average_points: z.number().nullable().optional(),
});
export type Ranking = z.infer<typeof RankingSchema>;

export const MatchAllianceSchema = z.object({
  color: z.string(),
  score: z.number().nullable().optional(),
  teams: z
    .array(
      z.object({
        team: z.object({
          id: z.number(),
          name: z.string().nullable().optional(),
        }),
        sitting: z.boolean().optional(),
      }),
    )
    .optional(),
});
export type MatchAlliance = z.infer<typeof MatchAllianceSchema>;

export const MatchSchema = z.object({
  id: z.number(),
  event: z.object({ id: z.number(), name: z.string().optional() }).optional(),
  division: z
    .object({ id: z.number(), name: z.string().optional() })
    .nullable()
    .optional(),
  round: z.number(),
  instance: z.number().optional(),
  matchnum: z.number(),
  scheduled: z.string().nullable().optional(),
  started: z.string().nullable().optional(),
  scored: z.boolean().optional(),
  field: z.string().nullable().optional(),
  alliances: z.array(MatchAllianceSchema),
  name: z.string().nullable().optional(),
});
export type Match = z.infer<typeof MatchSchema>;

export const SeasonSchema = z.object({
  id: z.number(),
  name: z.string(),
  program: z.object({ id: z.number(), code: z.string().optional() }).optional(),
  start: z.string().optional(),
  end: z.string().optional(),
});
export type Season = z.infer<typeof SeasonSchema>;

export const PagedMetaSchema = z.object({
  current_page: z.number(),
  last_page: z.number(),
  per_page: z.number(),
  total: z.number(),
});

export function PagedResponseSchema<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    data: z.array(item),
    meta: PagedMetaSchema.optional(),
  });
}
