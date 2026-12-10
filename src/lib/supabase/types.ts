import type seed from "@/components/sites/kskk/seed.json";
import type organizations from "@/components/sites/kskk/opd.json";

export const roles = [
  "Pimpinan Daerah",
  "Admin KSKK",
  "Tim Pengendali KSKK",
  "Kepala OPD",
  "Operator OPD",
  "Inspektorat/APIP",
] as const;
export type Role = (typeof roles)[number];
export type Versioned = {
  version?: number;
  created_at?: string;
  updated_at?: string;
};
export type Evidence = {
  id: string;
  name: string;
  date: string;
  path: string;
  size: number;
  mime: string;
  activityId: string | null;
  lhpId: string | null;
};
export type Activity = Omit<(typeof seed.activities)[number], "evidence"> &
  Versioned & { evidence: Evidence[] };
export type Organization = (typeof organizations)[number];
export type SectionRow = Versioned & {
  id: string;
  module: string;
  section: string;
  opdId: string | null;
  code: string;
  description: string;
  unit: string;
  value: string;
  period: string;
  status: string;
};
export type Profile = {
  id: string;
  name: string;
  role: Role;
  opdId: string | null;
  active: boolean;
};
export type AppState = {
  activities: Activity[];
  milestones: ((typeof seed.milestones)[number] & Versioned)[];
  warnings: ((typeof seed.warnings)[number] & Versioned)[];
  procurement: ((typeof seed.procurement)[number] & Versioned)[];
  lhp: (Omit<(typeof seed.lhp)[number], "evidence"> &
    Versioned & { evidence: Evidence[] })[];
  notifications: ((typeof seed.notifications)[number] & {
    created_at: string;
  })[];
  settings: typeof seed.settings & Versioned;
  opd: Organization[];
  sections: SectionRow[];
};
export function emptyState(): AppState {
  return {
    activities: [],
    milestones: [],
    warnings: [],
    procurement: [],
    lhp: [],
    notifications: [],
    opd: [],
    sections: [],
    settings: {
      region: "Pemerintah Daerah",
      year: "2026",
      weights: [25, 25, 25, 25],
    },
  };
}
