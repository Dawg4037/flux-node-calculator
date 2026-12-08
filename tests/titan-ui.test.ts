import { describe, expect, it } from "vitest";
import type { NetworkResponse, TitanResponse } from "../shared/api.ts";
import { titanAprPct } from "../shared/rewards.ts";
import { fmtPctRange, setFormatLanguage } from "../web/src/format.ts";
import { en } from "../web/src/i18n/en.tsx";
import { pl } from "../web/src/i18n/pl.tsx";
import { ru } from "../web/src/i18n/ru.tsx";
import { runProjection, titanFirstMonthFlux, titanRateRange, type Market } from "../web/src/model.ts";
import { DEFAULT_STATE } from "../web/src/state.ts";

const network: NetworkResponse = {
  height: 3_063_554,
  nodes: { cumulus: 3_515, nimbus: 1_673, stratus: 1_782 },
  rewardPerBlock: { cumulus: 0.9, nimbus: 3.15, stratus: 8.1 },
  totalBlockReward: 14,
  chainBlockReward: 14,
  nextReductionHeight: 3_100_000,
  blocksToNextReduction: 36_446,
  nextReductionEta: "2027-01-01T00:00:00Z",
  updatedAt: "2026-12-08T00:00:00Z",
  stale: false,
};

const titan: TitanResponse = {
  lockups: [
    { months: 3, feePct: 65 },
    { months: 6, feePct: 60 },
    { months: 12, feePct: 55 },
  ],
  nodes: { cumulus: 0, nimbus: 0, stratus: 238 },
  minStake: 50,
  maxStake: 100_000,
  capacity: 9_520_000,
  staked: 9_339_524,
  available: 180_476,
  open: true,
  updatedAt: "2026-12-08T00:00:00Z",
  stale: false,
};

describe("Titan rate range for the Tiers table", () => {
  it("spans the lowest and highest lockup rate and fee", () => {
    const r = titanRateRange(titan, network)!;
    const apr = (fee: number) => titanAprPct(fee, titan.nodes, network.height, network.nodes);
    expect(r.low).toBeCloseTo(apr(65), 10);
    expect(r.high).toBeCloseTo(apr(55), 10);
    expect(r.low).toBeLessThan(r.high);
    expect([r.minFee, r.maxFee]).toEqual([55, 65]);
  });

  it("is null without lockups", () => {
    expect(titanRateRange({ ...titan, lockups: [] }, network)).toBeNull();
  });

  it("formats as a range, or one figure when both ends match", () => {
    setFormatLanguage("en-US", en.fmt);
    expect(fmtPctRange(4.08, 5.31)).toBe("4.1–5.3%");
    expect(fmtPctRange(4.12, 4.08)).toBe("4.1%");
    expect(en.network.afterFee(55, 65)).toBe("after 55–65% fee");
    expect(en.network.afterFee(40, 40)).toBe("after 40% fee");
  });
});

describe("Titan FLUX per month on the lockup rows", () => {
  it("equals the projection's first-month Titan FLUX", () => {
    const market: Market = { network, price: 0.07, titan };
    for (const l of titan.lockups) {
      const setup = { ...DEFAULT_STATE.a, nodes: { cumulus: 0, nimbus: 0, stratus: 0 }, titan: 10_000, titanMonths: l.months };
      const p = runProjection(DEFAULT_STATE, setup, market, { months: 1, priceChangePct: 0, growthPct: 0 });
      expect(titanFirstMonthFlux(10_000, l, titan, network)).toBeCloseTo(p.months[0]!.titanFlux, 10);
    }
  });

  it("scales with the stake and falls with the fee", () => {
    const [l3, , l12] = titan.lockups;
    expect(titanFirstMonthFlux(20_000, l12!, titan, network)).toBeCloseTo(2 * titanFirstMonthFlux(10_000, l12!, titan, network), 10);
    expect(titanFirstMonthFlux(10_000, l3!, titan, network)).toBeLessThan(titanFirstMonthFlux(10_000, l12!, titan, network));
    expect(titanFirstMonthFlux(0, l12!, titan, network)).toBe(0);
  });

  it("labels the lockups and the per-10,000 figure", () => {
    expect(en.earnings.titan.months(12)).toBe("12 months");
    expect(en.earnings.titan.perMonth("44.1", null)).toBe("≈ 44.1 FLUX / month");
    expect(en.earnings.titan.perMonth("44.1", "10,000")).toBe("≈ 44.1 FLUX / month per 10,000 FLUX");
    expect([1, 3, 6, 12, 22].map(pl.earnings.titan.months)).toEqual([
      "1 miesiąc",
      "3 miesiące",
      "6 miesięcy",
      "12 miesięcy",
      "22 miesiące",
    ]);
    expect([1, 3, 6, 12, 21].map(ru.earnings.titan.months)).toEqual([
      "1 месяц",
      "3 месяца",
      "6 месяцев",
      "12 месяцев",
      "21 месяц",
    ]);
  });
});
