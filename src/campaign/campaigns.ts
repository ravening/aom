/**
 * The campaign shelf: every campaign this game tells, as plain data.
 * Progress is tracked per campaign (plus the legacy Claw Gate key).
 */
import { ACT_NAMES, MISSIONS, type Mission } from "./missions";
import { FALL_OF_THE_TRIDENT } from "./fot";
import { GOLDEN_GIFT, LEARN_TO_PLAY, NEW_ATLANTIS } from "./extra-campaigns";

export interface CampaignDef {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly actNames: readonly string[];
  readonly missions: readonly Mission[];
}

export const CAMPAIGNS: readonly CampaignDef[] = [
  {
    id: "claw-gate",
    title: "The Claw Gate",
    subtitle: "Follow Althea and her band from the Greek islands to sunken Atlantis.",
    actNames: ACT_NAMES,
    missions: MISSIONS,
  },
  {
    id: "fall-of-the-trident",
    title: "Fall of the Trident",
    subtitle: "Arkantos, admiral of Atlantis, against the plots of Gargarensis and the Titans.",
    actNames: ["Prologue & Greece", "Egypt", "The Norse North", "Atlantis"],
    missions: FALL_OF_THE_TRIDENT,
  },
  {
    id: "golden-gift",
    title: "The Golden Gift",
    subtitle: "Brokk and Eitri race to forge a mechanical boar for Freyr.",
    actNames: ["The Contest"],
    missions: GOLDEN_GIFT,
  },
  {
    id: "new-atlantis",
    title: "The New Atlantis",
    subtitle: "Kastor leads a lost people home — and into the War of the Titans.",
    actNames: ["Exile", "The Titans Walk", "War of the Titans"],
    missions: NEW_ATLANTIS,
  },
  {
    id: "learn-to-play",
    title: "Learn to Play",
    subtitle: "Three short lessons: harvest, soldiers, and the gifts of the gods.",
    actNames: ["Lessons"],
    missions: LEARN_TO_PLAY,
  },
];

export function campaignById(id: string): CampaignDef {
  return CAMPAIGNS.find((c) => c.id === id) ?? CAMPAIGNS[0]!;
}
