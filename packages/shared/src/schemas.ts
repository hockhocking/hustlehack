import { z } from 'zod';

export const LOCAL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const LocalDateSchema = z
  .string()
  .regex(LOCAL_DATE_REGEX, 'Expected YYYY-MM-DD local date');

export const HustleStatusSchema = z.enum(['active', 'paused', 'shipped']);
export const EcosystemTagSchema = z.enum([
  'HustleHack',
  'juicedUP',
  'ejesse.com',
  'Independent',
]);
export const HabitFrequencySchema = z.enum(['daily', 'weekly']);
export const HabitLogStatusSchema = z.enum(['done', 'frozen']);

export const UserProfileSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  username: z.string().min(2).max(40),
  displayName: z.string().min(1).max(80),
  timezone: z.string().min(1),
  weeklyGoalMinutes: z.number().int().min(30).max(4200),
  reminderHour: z.number().int().min(0).max(23),
  reminderEnabled: z.boolean(),
});

export const UpdateProfileInputSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  weeklyGoalMinutes: z.number().int().min(30).max(4200).optional(),
  reminderHour: z.number().int().min(0).max(23).optional(),
  reminderEnabled: z.boolean().optional(),
});

export const MilestoneSchema = z.object({
  id: z.string(),
  hustleId: z.string(),
  title: z.string().min(1).max(120),
  targetDate: LocalDateSchema.nullable(),
  completedAt: z.string().nullable(),
});

export const CreateMilestoneInputSchema = z.object({
  title: z.string().trim().min(1, 'Milestone title is required').max(120),
  targetDate: LocalDateSchema.nullable().optional(),
});

export const HustleSchema = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string().min(1).max(80),
  description: z.string().max(280),
  category: z.string().min(1).max(40),
  ecosystemTag: EcosystemTagSchema,
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  status: HustleStatusSchema,
  createdAt: z.string(),
  milestones: z.array(MilestoneSchema).default([]),
});

export const CreateHustleInputSchema = z.object({
  title: z.string().trim().min(1, 'Project name is required').max(80),
  description: z.string().trim().max(280).default(''),
  category: z.string().trim().min(1).max(40).default('SaaS'),
  ecosystemTag: EcosystemTagSchema.default('HustleHack'),
  colorHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .default('#0F766E'),
});

export const UpdateHustleInputSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(280).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  ecosystemTag: EcosystemTagSchema.optional(),
  colorHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
  status: HustleStatusSchema.optional(),
});

export const HabitSchema = z.object({
  id: z.string(),
  hustleId: z.string(),
  userId: z.string(),
  title: z.string().min(1).max(100),
  frequencyType: HabitFrequencySchema,
  targetPerWeek: z.number().int().min(1).max(7),
  graceDaysPerMonth: z.number().int().min(0).max(6),
  isArchived: z.boolean(),
  createdAt: z.string(),
});

export const CreateHabitInputSchema = z.object({
  hustleId: z.string().min(1, 'Choose a Hustle'),
  title: z.string().trim().min(1, 'Habit title is required').max(100),
  frequencyType: HabitFrequencySchema.default('daily'),
  targetPerWeek: z.number().int().min(1).max(7).default(7),
  graceDaysPerMonth: z.number().int().min(0).max(6).default(2),
});

export const HabitLogSchema = z.object({
  id: z.string(),
  habitId: z.string(),
  userId: z.string(),
  localDate: LocalDateSchema,
  status: HabitLogStatusSchema,
  note: z.string().max(240),
  loggedAt: z.string(),
});

export const UpsertHabitLogInputSchema = z.object({
  habitId: z.string().min(1),
  localDate: LocalDateSchema,
  status: HabitLogStatusSchema.default('done'),
  note: z.string().trim().max(240).default(''),
});

export const FocusSessionSchema = z.object({
  id: z.string(),
  userId: z.string(),
  hustleId: z.string(),
  durationMinutes: z.number().int().min(1).max(480),
  startedAt: z.string(),
  endedAt: z.string(),
  reflection: z.string().max(400),
});

export const CreateFocusSessionInputSchema = z.object({
  hustleId: z.string().min(1),
  durationMinutes: z.number().int().min(1).max(480),
  startedAt: z.string().min(1),
  endedAt: z.string().min(1),
  reflection: z.string().trim().max(400).default(''),
  autoCheckHabitId: z.string().optional(),
  localDate: LocalDateSchema.optional(),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;
export type UpdateProfileInput = z.infer<typeof UpdateProfileInputSchema>;
export type Milestone = z.infer<typeof MilestoneSchema>;
export type CreateMilestoneInput = z.infer<typeof CreateMilestoneInputSchema>;
export type Hustle = z.infer<typeof HustleSchema>;
export type CreateHustleInput = z.infer<typeof CreateHustleInputSchema>;
export type UpdateHustleInput = z.infer<typeof UpdateHustleInputSchema>;
export type Habit = z.infer<typeof HabitSchema>;
export type CreateHabitInput = z.infer<typeof CreateHabitInputSchema>;
export type HabitLog = z.infer<typeof HabitLogSchema>;
export type UpsertHabitLogInput = z.infer<typeof UpsertHabitLogInputSchema>;
export type FocusSession = z.infer<typeof FocusSessionSchema>;
export type CreateFocusSessionInput = z.infer<typeof CreateFocusSessionInputSchema>;
export type EcosystemTag = z.infer<typeof EcosystemTagSchema>;
