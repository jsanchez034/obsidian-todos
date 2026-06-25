import { mkdir } from "fs/promises";

const VALID_THEMES = ["light", "dark", "nasa"] as const;
type Theme = (typeof VALID_THEMES)[number];

export interface CosmicProgressConfig {
  enabled: boolean;
  ambientDrift: boolean;
}

const DEFAULT_COSMIC_PROGRESS: CosmicProgressConfig = {
  enabled: false,
  ambientDrift: true,
};

export interface AppConfig {
  hotkey: string;
  scanlines: boolean;
  theme?: Theme;
  cosmicProgress: CosmicProgressConfig;
}

export const DEFAULT_CONFIG: AppConfig = {
  hotkey: "CommandOrControl+Shift+T",
  scanlines: false,
  cosmicProgress: DEFAULT_COSMIC_PROGRESS,
};

/**
 * Parse and validate the `cosmicProgress` field.
 * Returns defaults if the value is missing, null, not an object, or has invalid field types.
 */
function parseCosmicProgress(raw: unknown): CosmicProgressConfig {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_COSMIC_PROGRESS };
  }
  const obj = raw as Record<string, unknown>;
  const enabled = typeof obj.enabled === "boolean" ? obj.enabled : DEFAULT_COSMIC_PROGRESS.enabled;
  const ambientDrift =
    typeof obj.ambientDrift === "boolean" ? obj.ambientDrift : DEFAULT_COSMIC_PROGRESS.ambientDrift;
  return { enabled, ambientDrift };
}

export async function loadConfig(configPath: string): Promise<AppConfig> {
  try {
    const text = await Bun.file(configPath).text();
    const parsed = JSON.parse(text);
    const theme = VALID_THEMES.includes(parsed.theme) ? (parsed.theme as Theme) : undefined;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      theme,
      cosmicProgress: parseCosmicProgress(parsed.cosmicProgress),
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export async function ensureConfig(configDir: string, configPath: string) {
  try {
    await Bun.file(configPath).text();
  } catch {
    await mkdir(configDir, { recursive: true });
    await Bun.write(configPath, JSON.stringify(DEFAULT_CONFIG, null, 2) + "\n");
  }
}
