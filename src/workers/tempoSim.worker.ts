/**
 * tempoSim.worker.ts — Non-blocking Web Worker wrapper for Stage 1 & Stage 2 Tempo Synthesis
 * and On-Demand Master League Best Buddy Analysis.
 */

import {
  Stage1SynthesisInput,
  synthesizeStage1Shortlists
} from "../data/tempoSynthesisEngine";
import {
  CoachOpponentPriors,
  DEFAULT_COACH_OPPONENT_PRIORS,
  analyzeMasterLeagueBestBuddy,
  selectFourTempoSlotsForArchetype
} from "../data/tempoTurnSimEngine";
import { TeamArchetype, TeamMember, TempoSlotKind } from "../data/pokemonDb";

export type TempoWorkerRequest =
  | {
      type: "SYNTHESIZE_TEMPO_TEAMS";
      requestId: string;
      input: Stage1SynthesisInput;
      priors?: CoachOpponentPriors;
    }
  | {
      type: "ANALYZE_ML_BEST_BUDDY";
      requestId: string;
      teamMembers: TeamMember[];
      league: string;
      input: Stage1SynthesisInput;
      priors?: CoachOpponentPriors;
    };

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<TempoWorkerRequest>) => void) | null;
  postMessage: (msg: unknown) => void;
};

ctx.onmessage = (ev: MessageEvent<TempoWorkerRequest>) => {
  const msg = ev.data;
  if (!msg) return;
  try {
    if (msg.type === "SYNTHESIZE_TEMPO_TEAMS") {
      const s1 = synthesizeStage1Shortlists(msg.input);
      const priors = msg.priors || DEFAULT_COACH_OPPONENT_PRIORS;
      const curated: Record<TeamArchetype, Record<TempoSlotKind, ReturnType<typeof selectFourTempoSlotsForArchetype>[TempoSlotKind]>> = {
        ABC: selectFourTempoSlotsForArchetype(s1.shortlistsByArchAndSlot.ABC, s1.coreDist, priors),
        ABB: selectFourTempoSlotsForArchetype(s1.shortlistsByArchAndSlot.ABB, s1.coreDist, priors),
        DUO: selectFourTempoSlotsForArchetype(s1.shortlistsByArchAndSlot.DUO, s1.coreDist, priors)
      };
      ctx.postMessage({
        type: "SYNTHESIZE_TEMPO_TEAMS_RESULT",
        requestId: msg.requestId,
        curated,
        poolCount: s1.pool.length,
        gmHash: s1.gmHash
      });
    } else if (msg.type === "ANALYZE_ML_BEST_BUDDY") {
      const s1 = synthesizeStage1Shortlists({ ...msg.input, shortlistPerSlot: 1 });
      const report = analyzeMasterLeagueBestBuddy(
        msg.teamMembers,
        msg.league,
        s1.coreDist,
        msg.priors || DEFAULT_COACH_OPPONENT_PRIORS
      );
      ctx.postMessage({
        type: "ANALYZE_ML_BEST_BUDDY_RESULT",
        requestId: msg.requestId,
        report
      });
    }
  } catch (err) {
    ctx.postMessage({
      type: "TEMPO_WORKER_ERROR",
      requestId: msg.requestId,
      error: err instanceof Error ? err.message : String(err)
    });
  }
};
