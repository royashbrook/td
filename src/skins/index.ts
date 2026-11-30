import { garden } from "./garden.ts";
import { space } from "./space.ts";
import { sweets } from "./sweets.ts";
import type { Skin } from "./types.ts";

export const SKINS: Skin[] = [garden, space, sweets];
export const DEFAULT_SKIN = garden.id;
export const skinById = (id: string) => SKINS.find((s) => s.id === id) ?? garden;
export type { Skin };
