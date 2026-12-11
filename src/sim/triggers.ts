/**
 * Scenario triggers: plain-data condition → action rules evaluated by the
 * simulation every tick. Campaigns and editor scenarios use the same
 * engine: a trigger fires dialogue, spawns, resources, objectives or an
 * ending when its condition becomes true. Everything is serialisable JSON
 * so triggers ride along in saves and scenario files unchanged.
 */

export type TriggerCondition =
  /** Fires once the mission clock reaches the delay (every interval if repeatable). */
  | { type: "timer"; afterSeconds: number }
  /** Fires when enough units have died (optionally only a def / a victim's owner). */
  | { type: "unitKilled"; count?: number; defId?: string; owner?: number }
  /** Fires when buildings have fallen (optionally only a victim's owner's). */
  | { type: "buildingDestroyed"; count?: number; owner?: number }
  /** Fires when a matching unit first steps inside the area. */
  | { type: "unitEntersArea"; x: number; z: number; radius: number; owner?: number; defId?: string };

export type TriggerAction =
  | { type: "dialogue"; speaker: string; text: string }
  | { type: "chat"; text: string }
  | { type: "setObjective"; text: string }
  | { type: "spawnUnit"; defId: string; owner: number; x: number; z: number }
  | { type: "giveResources"; owner: number; food?: number; wood?: number; gold?: number; favor?: number }
  | { type: "moveCamera"; x: number; z: number }
  /** Cinematic camera path: the view visits each point in turn. */
  | { type: "cameraTrack"; points: readonly { x: number; z: number }[] }
  /** Betrayal/conversion: matching units change owner (e.g. a clan turning hostile). */
  | { type: "playerSwitch"; fromOwner: number; toOwner: number; defId?: string }
  /** Shapeshift/reveal: every matching unit takes a new form. */
  | { type: "transformUnit"; fromDefId: string; toDefId: string; owner?: number }
  | { type: "winPlayer"; owner: number }
  | { type: "losePlayer"; owner: number };

export interface TriggerDef {
  readonly id: string;
  /** Fire once, then never again. Repeatable triggers fire on every met condition. */
  readonly once: boolean;
  readonly condition: TriggerCondition;
  readonly actions: readonly TriggerAction[];
}

/** What a fired trigger asks the game (UI layer) to do, drained each frame. */
export type TriggerEvent =
  | { kind: "dialogue"; speaker: string; text: string }
  | { kind: "chat"; text: string }
  | { kind: "setObjective"; text: string }
  | { kind: "moveCamera"; x: number; z: number }
  | { kind: "cameraTrack"; points: readonly { x: number; z: number }[] }
  | { kind: "win"; owner: number }
  | { kind: "lose"; owner: number };
