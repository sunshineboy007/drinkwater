export type Lighting = 'auto' | 'day' | 'night';

export const cupIcons = [
  'water-outline',
  'cafe-outline',
  'flask-outline',
  'wine-outline',
  'beer-outline',
] as const;
export type Cup = { id: string; name: string; ml: number; icon: (typeof cupIcons)[number] };

export interface UserSettings {
  cups?: Cup[];
  defaultCup?: string;
  reminderMode?: 'smart' | 'fixed';
  goalMl: number;
  mlPerCup: number;
  lighting: Lighting;
  haptics: boolean;
  reminderInterval: number;
  quietStart: string;
  quietEnd: string;
  reminderEnabled: boolean;
  widgetReminder?: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  goalMl: 2000,
  mlPerCup: 250,
  lighting: 'auto',
  haptics: true,
  reminderInterval: 30,
  quietStart: '23:00',
  quietEnd: '07:00',
  reminderEnabled: false,
};

export interface Entry {
  widgetKey?: string;
  id: number;
  time: string;
  ml: number;
}

// Pre-upgrade totals have no per-drink timestamps.
export interface LegacyTotal {
  cups: number;
  goalMet: boolean;
  mlPerCup?: number;
  dailyGoal?: number;
}

export interface Day {
  goalMl: number;
  mlPerCup: number;
  entries: Entry[];
  legacy?: LegacyTotal;
}

export type PostcardStyle = 'sun' | 'moon' | 'journal';
export interface Postcard {
  week: string;
  read: boolean;
  style: PostcardStyle;
  body: string;
  scene: { version: 1; name: string; age: number; stage: number; night: boolean };
  facts: {
    rows: { goal: number; ml: number; met: boolean; unknown: number; points: number }[];
    nights: number;
    drinks: number;
  };
}

export interface DrinkingState {
  postcards?: Record<string, Postcard>;
  version: 3;
  widgetCursor?: string;
  date: string;
  days: Record<string, Day>;
  nextId: number;
  settings: UserSettings;
  world: { created: string; name: string } | null;
  peak: number;
}
