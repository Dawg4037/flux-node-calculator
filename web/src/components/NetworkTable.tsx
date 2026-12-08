import type { NetworkResponse, TitanResponse } from "../../../shared/api.ts";
import {
  BLOCK_TIME_SECONDS,
  COLLATERAL,
  TIERS,
  TIER_LABEL,
  dailyFluxPerNode,
  fluxAprPct,
  parallelAssetMultiplier,
  totalAprPct,
} from "../../../shared/rewards.ts";
import { fmtDuration, fmtFlux, fmtInt, fmtPct, fmtPctRange } from "../format.ts";
import { useT } from "../i18n/index.tsx";
import { paActiveNow, parallelAssetsFor, titanRateRange } from "../model.ts";
import type { AppState } from "../state.ts";
import { HowItWorksButton } from "./HowItWorks.tsx";
import { Section, TierSwatch } from "./ui.tsx";

export function NetworkTable({
  network,
  titan,
  state,
  onOpenTitan,
}: {
  network: NetworkResponse | null;
  titan: TitanResponse | null;
  state: AppState;
  /** Shows the Titan section of Earnings and ROI. */
  onOpenTitan: () => void;
}) {
  const t = useT().network;
  const range = network && titan ? titanRateRange(titan, network) : null;
  const titanNodes =
    titan &&
    TIERS.slice()
      .reverse()
      .filter((tier) => titan.nodes[tier] > 0)
      .map((tier) => `${fmtInt(titan.nodes[tier])} ${TIER_LABEL[tier]}`)
      .join(" + ");
  const paMult = paActiveNow(state) ? parallelAssetMultiplier({ count: state.paCount, valuePct: 100, endHeight: 0 }) : 0;
  const titanCols = paMult > 0 ? 7 : 6;
  const pa = paMult > 0 && network ? parallelAssetsFor(state, { network, price: 0, titan: null }) : undefined;
  return (
    <Section
      title={t.title}
      aside={
        <>
          {t.live} <HowItWorksButton className="text-ink" />
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-muted">
            <tr className="border-b border-line">
              <th className="py-2 pr-4 font-normal">{t.tier}</th>
              <th className="py-2 pr-4 text-right font-normal">{t.collateral}</th>
              <th className="py-2 pr-4 text-right font-normal">{t.enabled}</th>
              <th className="py-2 pr-4 text-right font-normal">{t.perBlock}</th>
              <th className="py-2 pr-4 text-right font-normal">{t.perDay}</th>
              {paMult > 0 && <th className="py-2 pr-4 text-right font-normal">{t.withPa}</th>}
              <th className="py-2 pr-4 text-right font-normal">{t.paidEvery}</th>
              <th className="py-2 text-right font-normal">{t.rate}</th>
            </tr>
          </thead>
          <tbody className="num whitespace-nowrap">
            {TIERS.slice()
              .reverse()
              .map((tier) => network ? (
                <tr key={tier} className="border-b border-line/60">
                  <td className="py-2.5 pr-4">
                    <span className="flex items-center gap-2 font-medium">
                      <TierSwatch tier={tier} />
                      {TIER_LABEL[tier]}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-right">{fmtInt(COLLATERAL[tier])} FLUX</td>
                  <td className="py-2.5 pr-4 text-right">{fmtInt(network.nodes[tier])}</td>
                  <td className="py-2.5 pr-4 text-right">{fmtFlux(network.rewardPerBlock[tier])}</td>
                  <td className="py-2.5 pr-4 text-right">
                    {fmtFlux(dailyFluxPerNode(tier, network.height, network.nodes[tier]))} FLUX
                  </td>
                  {paMult > 0 && (
                    <td className="py-2.5 pr-4 text-right">
                      {fmtFlux(dailyFluxPerNode(tier, network.height, network.nodes[tier]) * (1 + paMult))} FLUX
                    </td>
                  )}
                  <td className="py-2.5 pr-4 text-right">
                    {fmtDuration(network.nodes[tier] * BLOCK_TIME_SECONDS * 1000)}
                  </td>
                  <td className="py-2.5 text-right">
                    {pa ? (
                      <>
                        <span className="font-semibold text-gain">
                          {fmtPct(totalAprPct(tier, network.height, network.nodes[tier], pa))}
                        </span>
                        <span className="block text-xs text-muted">
                          {t.native(fmtPct(fluxAprPct(tier, network.height, network.nodes[tier])))}
                        </span>
                      </>
                    ) : (
                      <span className="font-semibold text-gain">{fmtPct(fluxAprPct(tier, network.height, network.nodes[tier]))}</span>
                    )}
                  </td>
                </tr>
              ) : (
                // Placeholder row with the same height, so the page doesn't shift when data arrives.
                <tr key={tier} className="border-b border-line/60">
                  <td className="py-2.5 pr-4">
                    <span className="flex items-center gap-2 font-medium">
                      <TierSwatch tier={tier} />
                      {TIER_LABEL[tier]}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-right">{fmtInt(COLLATERAL[tier])} FLUX</td>
                  {Array.from({ length: paMult > 0 ? 6 : 5 }, (_, i) => (
                    <td key={i} className={`py-2.5 text-right text-muted ${i < (paMult > 0 ? 5 : 4) ? "pr-4" : ""}`}>
                      —
                      {paMult > 0 && i === 5 && <span className="invisible block text-xs">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            {/* Titan: shared nodes anyone can stake into. Same two-line height loaded or not, so nothing shifts. */}
            <tr className="border-b border-line/60 bg-nimbus/10">
              <td className="py-2.5 pr-4 pl-2">
                <span className="font-medium">
                  {t.titan} <span className="font-normal text-muted">{t.shared}</span>
                </span>
                <span className="block text-xs text-muted">{t.noNode}</span>
              </td>
              {titan && range ? (
                <>
                  <td className="py-2.5 pr-4 text-right">{t.titanFrom(fmtInt(titan.minStake))}</td>
                  <td className="py-2.5 pr-4 text-right">{titanNodes || "—"}</td>
                  <td className="py-2.5 pr-4 text-right text-muted">—</td>
                  <td className="py-2.5 pr-4 text-right text-muted">—</td>
                  {paMult > 0 && <td className="py-2.5 pr-4 text-right text-muted">{t.notPaid}</td>}
                  <td className="py-2.5 pr-4 text-right">{t.twiceWeekly}</td>
                  <td className="py-2.5 text-right">
                    <a
                      href="#titan-stake"
                      title={t.titanLink}
                      onClick={(e) => {
                        e.preventDefault();
                        onOpenTitan();
                      }}
                      className="font-semibold text-gain underline decoration-dotted underline-offset-2"
                    >
                      {fmtPctRange(range.low, range.high)}
                    </a>
                    <span className="block text-xs text-muted">{t.afterFee(range.minFee, range.maxFee)}</span>
                  </td>
                </>
              ) : (
                Array.from({ length: titanCols }, (_, i) => (
                  <td key={i} className={`py-2.5 text-right text-muted ${i < titanCols - 1 ? "pr-4" : ""}`}>
                    —
                    {i === titanCols - 1 && <span className="invisible block text-xs">—</span>}
                  </td>
                ))
              )}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        {t.footnote(paMult > 0 ? state.paCount : null)}
      </p>
    </Section>
  );
}
