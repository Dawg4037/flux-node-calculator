import { Fragment, type KeyboardEvent, type ReactNode } from "react";
import { COLLATERAL, TIERS, TIER_LABEL, titanAprPct, titanSiteApyPct, type ProjectionResult } from "../../../shared/rewards.ts";
import type { Currency } from "../../../shared/api.ts";
import { fmtFlux, fmtInt, fmtMoney, fmtMonths, fmtPct } from "../format.ts";
import { useT } from "../i18n/index.tsx";
import { hasHoldings, hasNodes, runProjection, titanFirstMonthFlux, titanLockupFor, type Market } from "../model.ts";
import type { AppState, Setup } from "../state.ts";
import { ParallelAssetsNote, ParallelAssetsSettings } from "./ParallelAssets.tsx";
import { Notice, NumberField, TierSwatch, Toggle } from "./ui.tsx";

interface Props {
  state: AppState;
  update: (p: Partial<AppState>) => void;
  market: Market;
}

const TITAN_URL = "https://titan.runonflux.io/";

function TitanInputs({
  setup,
  onChange,
  market,
  id,
}: {
  setup: Setup;
  onChange: (s: Setup) => void;
  market: Market;
  /** Anchor id; only Setup A's section has one. */
  id?: string;
}) {
  const t = useT().earnings.titan;
  const titan = market.titan;
  if (!titan) return null;
  const lockup = titanLockupFor(setup, titan);
  const { network } = market;
  const site = lockup ? titanSiteApyPct(lockup.feePct, titan.nodes, network.height, network.nodes) : 0;
  const staked = setup.titan > 0;
  // With no amount entered, each lockup shows what 10,000 FLUX would earn.
  const perFlux = staked ? setup.titan : 10_000;
  const pick = (months: number) => onChange({ ...setup, titanMonths: months });

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = titan.lockups.length;
    const next = (i + step + n) % n;
    pick(titan.lockups[next]!.months);
    (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
  };

  return (
    <fieldset id={id} tabIndex={id ? -1 : undefined} className="scroll-mt-4 space-y-2 outline-none">
      <legend className="text-sm font-medium">{t.title}</legend>
      <p className="text-xs text-muted">{t.intro}</p>
      <NumberField
        inline
        compact
        label={t.amount}
        suffix="FLUX"
        step={50}
        max={10_000_000}
        value={setup.titan}
        onChange={(n) => onChange({ ...setup, titan: n })}
      />
      <div role="radiogroup" aria-label={t.lockup} className="space-y-1.5">
        {titan.lockups.map((l, i) => {
          const on = l.months === lockup?.months;
          const rate = titanAprPct(l.feePct, titan.nodes, network.height, network.nodes);
          const month = titanFirstMonthFlux(perFlux, l, titan, network);
          return (
            <button
              key={l.months}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => pick(l.months)}
              onKeyDown={(e) => onKey(e, i)}
              className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-md border px-3 py-1 text-left ${
                on ? "border-nimbus bg-nimbus/15" : "border-line hover:border-muted"
              }`}
            >
              <span className="flex flex-col">
                <span className="text-sm/tight font-semibold">{t.months(l.months)}</span>
                <span className="text-xs/tight text-muted">{t.fee(l.feePct)}</span>
              </span>
              <span className="num flex flex-col text-right">
                <span className="text-lg/tight font-bold text-gain">{fmtPct(rate)}</span>
                <span className="text-xs/tight text-muted">{t.perMonth(fmtFlux(month), staked ? null : fmtInt(perFlux))}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="space-y-1 text-xs text-muted">
        <details>
          <summary className="cursor-pointer underline decoration-dotted underline-offset-2">{t.about}</summary>
          <div className="mt-1 space-y-1">
            {lockup && <p>{t.note(fmtPct(site))}</p>}
            <p>{t.notes}</p>
          </div>
        </details>
        {staked && setup.titan < titan.minStake && <p className="text-loss">{t.min(fmtInt(titan.minStake))}</p>}
        {staked && setup.titan > titan.maxStake && <p className="text-loss">{t.max(fmtInt(titan.maxStake))}</p>}
        {staked && !titan.open && <p className="text-loss">{t.closed(fmtInt(titan.available))}</p>}
        {titan.updatedAt === null && <p>{t.defaults}</p>}
        <p>
          <span className="num">{t.room(fmtInt(titan.available))}</span> ·{" "}
          <a className="underline" href={TITAN_URL} rel="noopener noreferrer" target="_blank">
            {t.link} ↗
          </a>
        </p>
      </div>
    </fieldset>
  );
}

interface BreakdownRow {
  key: string;
  label: ReactNode;
  locked: number;
  native: number;
  pa: number;
  revenue: number;
  cost: number;
  rate: number;
}

/** One line per node tier and for Titan, adding up to the totals above. */
function Breakdown({
  state,
  setup,
  market,
  flat,
  showPa,
}: {
  state: AppState;
  setup: Setup;
  market: Market;
  flat: ProjectionResult;
  showPa: boolean;
}) {
  const all = useT();
  const t = all.earnings.breakdown;
  const c = state.currency;
  const priced = market.price !== null;
  const money = (v: number) => (priced ? fmtMoney(v, c) : "—");
  const paValue = state.pa ? state.paValue / 100 : 0;
  const year = flat.months.slice(0, 12);
  const m1 = flat.months[0]!;
  const nodeFlux = (m: (typeof year)[number]) => m.flux.cumulus + m.flux.nimbus + m.flux.stratus;
  // A tier's share of the month's parallel assets is its share of the month's node rewards.
  const paShare = (m: (typeof year)[number], v: number) => (nodeFlux(m) > 0 ? (m.paFlux * v) / nodeFlux(m) : 0);

  const rows: BreakdownRow[] = [];
  for (const tier of TIERS.slice().reverse()) {
    const n = setup.nodes[tier];
    if (!(n > 0)) continue;
    const native = m1.flux[tier];
    const pa = paShare(m1, native);
    const yearFlux = year.reduce((sum, m) => sum + m.flux[tier] + paShare(m, m.flux[tier]) * paValue, 0);
    rows.push({
      key: tier,
      label: (
        <span className="flex items-center gap-2">
          <TierSwatch tier={tier} />
          {TIER_LABEL[tier]} × {fmtInt(n)}
        </span>
      ),
      locked: n * COLLATERAL[tier],
      native,
      pa,
      revenue: (native + pa * paValue) * m1.price,
      cost: n * Math.max(0, setup.cost[tier] || 0),
      rate: (yearFlux / (n * COLLATERAL[tier])) * 100,
    });
  }
  if (setup.titan > 0) {
    const lockup = titanLockupFor(setup, market.titan);
    rows.push({
      key: "titan",
      label: lockup ? `Titan · ${all.earnings.titan.lockOption(lockup.months, lockup.feePct)}` : "Titan",
      locked: setup.titan,
      native: m1.titanFlux,
      pa: 0,
      revenue: m1.titanFlux * m1.price,
      cost: 0,
      rate: (year.reduce((sum, m) => sum + m.titanFlux, 0) / setup.titan) * 100,
    });
  }
  // A single line would only repeat the totals.
  if (rows.length < 2) return null;

  const yearAll = year.reduce((sum, m) => sum + m.fluxTotal + m.paFlux * paValue, 0);
  const total: BreakdownRow = {
    key: "total",
    label: t.total,
    locked: flat.collateralFlux,
    native: m1.fluxTotal,
    pa: m1.paFlux,
    revenue: m1.revenue,
    cost: m1.cost,
    rate: flat.collateralFlux > 0 ? (yearAll / flat.collateralFlux) * 100 : 0,
  };

  const cells = (r: BreakdownRow, bold = false) => (
    <tr key={r.key} className={bold ? "font-semibold" : "border-b border-line/60"}>
      <td className="py-2 pr-4 whitespace-nowrap">{r.label}</td>
      <td className="py-2 pr-4 text-right">{fmtInt(r.locked)}</td>
      <td className="py-2 pr-4 text-right">{fmtFlux(r.native)}</td>
      {showPa && <td className="py-2 pr-4 text-right">{r.key === "titan" ? "—" : fmtFlux(r.pa)}</td>}
      <td className="py-2 pr-4 text-right">{money(r.revenue)}</td>
      <td className="py-2 pr-4 text-right">{money(r.cost)}</td>
      <td className={`py-2 pr-4 text-right ${!priced ? "" : r.revenue - r.cost >= 0 ? "text-gain" : "text-loss"}`}>
        {money(r.revenue - r.cost)}
      </td>
      <td className="py-2 text-right font-semibold text-gain">{fmtPct(r.rate)}</td>
    </tr>
  );

  return (
    <div className="mt-6">
      <h4 className="mb-2 text-sm font-medium text-muted">{t.title}</h4>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-muted">
            <tr className="border-b border-line">
              <th className="py-2 pr-4 font-normal" />
              <th className="py-2 pr-4 text-right font-normal">{t.locked}</th>
              <th className="py-2 pr-4 text-right font-normal">{t.native}</th>
              {showPa && <th className="py-2 pr-4 text-right font-normal">{t.pa}</th>}
              <th className="py-2 pr-4 text-right font-normal">{t.revenue}</th>
              <th className="py-2 pr-4 text-right font-normal">{t.cost}</th>
              <th className="py-2 pr-4 text-right font-normal">{t.net}</th>
              <th className="py-2 text-right font-normal">{t.rate}</th>
            </tr>
          </thead>
          <tbody className="num">
            {rows.map((r) => cells(r))}
            {cells(total, true)}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SetupInputs({
  setup,
  onChange,
  currency,
  market,
  titanId,
}: {
  setup: Setup;
  onChange: (s: Setup) => void;
  currency: Currency;
  market: Market;
  titanId?: string;
}) {
  const sym = currency.toUpperCase();
  const t = useT().earnings;
  return (
    <div className="space-y-4">
      {/* One line per tier; the column headings stand in for each box's label. */}
      <div className="grid grid-cols-[minmax(0,6rem)_minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-x-2 gap-y-1.5">
        <span />
        <span aria-hidden className="text-xs text-muted">
          {t.nodes}
        </span>
        <span aria-hidden className="text-xs text-muted">
          {t.costPerNode}
        </span>
        {TIERS.slice()
          .reverse()
          .map((tier) => (
            <Fragment key={tier}>
              <span className="flex items-center gap-2 text-sm font-medium">
                <TierSwatch tier={tier} />
                {TIER_LABEL[tier]}
              </span>
              <NumberField
                compact
                hideLabel
                label={`${TIER_LABEL[tier]}: ${t.nodes}`}
                integer
                max={10_000}
                value={setup.nodes[tier]}
                onChange={(n) => onChange({ ...setup, nodes: { ...setup.nodes, [tier]: n } })}
              />
              <NumberField
                compact
                hideLabel
                label={`${TIER_LABEL[tier]}: ${t.costPerNode}`}
                suffix={sym}
                step={0.5}
                max={1e9}
                value={setup.cost[tier]}
                onChange={(n) => onChange({ ...setup, cost: { ...setup.cost, [tier]: n } })}
              />
            </Fragment>
          ))}
      </div>
      <TitanInputs setup={setup} onChange={onChange} market={market} id={titanId} />
      <NumberField
        label={t.setupCost}
        suffix={sym}
        value={setup.upfront}
        onChange={(n) => onChange({ ...setup, upfront: n })}
        hint={t.setupHint}
      />
    </div>
  );
}

function Results({
  state,
  setup,
  market,
  title,
  compact = false,
}: {
  state: AppState;
  setup: Setup;
  market: Market;
  title?: string;
  compact?: boolean;
}) {
  const all = useT();
  const t = all.earnings;
  const c = state.currency;
  if (!hasHoldings(setup)) return <Notice>{t.addNode}</Notice>;
  // Without today's price, FLUX amounts still work; currency amounts show a dash.
  const priced = market.price !== null;
  const money = (v: number) => (priced ? fmtMoney(v, c) : "—");

  const flat = runProjection(state, setup, market, { months: 240, priceChangePct: 0, growthPct: 0 });
  const m1 = flat.months[0]!;
  const year1 = flat.months.slice(0, 12);
  const year1Flux = year1.reduce((s, m) => s + m.fluxTotal, 0);
  const year1Pa = year1.reduce((s, m) => s + m.paFlux, 0);
  const year1Net = year1.reduce((s, m) => s + m.net, 0);
  const coll = flat.collateralFlux;
  // Reward rate counts parallel assets at their relative value.
  const rate = ((year1Flux + year1Pa * (state.pa ? state.paValue / 100 : 0)) / coll) * 100;
  const net = m1.net;
  const showPa = state.pa && year1Pa > 0;

  return (
    <div>
      {title && <h3 className="mb-3 text-lg font-semibold">{title}</h3>}
      <dl className={`grid grid-cols-2 gap-x-6 gap-y-5 ${compact ? "" : "sm:grid-cols-3"}`}>
        <div>
          <dt className="text-sm text-muted">{showPa ? t.nativePerMonth : t.fluxPerDay}</dt>
          <dd className="num text-2xl font-semibold">
            {fmtFlux(showPa ? m1.fluxTotal : m1.fluxTotal / (365.25 / 12))}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{showPa ? t.paPerMonth : t.fluxPerMonth}</dt>
          <dd className="num text-2xl font-semibold">{fmtFlux(showPa ? m1.paFlux : m1.fluxTotal)}</dd>
          {showPa && <dd className="text-xs text-muted">{t.toClaim}</dd>}
        </div>
        <div>
          <dt className="text-sm text-muted">{showPa ? t.allFlux12 : t.flux12}</dt>
          <dd className="num text-2xl font-semibold">{fmtFlux(year1Flux + year1Pa)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t.revenue}</dt>
          <dd className="num text-xl">{money(m1.revenue)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t.costs}</dt>
          <dd className="num text-xl">{money(m1.cost)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t.net}</dt>
          <dd className={`num text-xl font-semibold ${!priced ? "" : net >= 0 ? "text-gain" : "text-loss"}`}>{money(net)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{setup.titan > 0 ? t.lockedWithTitan : t.collateralLocked}</dt>
          <dd className="num text-xl">{fmtInt(coll)} FLUX</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">
            {showPa ? t.ratePa : t.rate}
          </dt>
          <dd className="num text-xl font-semibold text-gain">{fmtPct(rate)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">{t.net12}</dt>
          <dd className={`num text-xl ${!priced ? "" : year1Net >= 0 ? "text-gain" : "text-loss"}`}>{money(year1Net)}</dd>
        </div>
      </dl>

      <Breakdown state={state} setup={setup} market={market} flat={flat} showPa={showPa} />

      {!priced ? (
        <div className="mt-6 rounded-md border border-line bg-surface p-4">
          <p className="text-sm text-muted">{t.breakEvenTitle}</p>
          <p className="mt-1 text-sm">{all.app.priceNeeded}</p>
        </div>
      ) : (
      <div className="mt-6 rounded-md border border-line bg-surface p-4">
        <p className="text-sm text-muted">{t.breakEvenTitle}</p>
        <p className="mt-1 text-xl font-semibold">
          {flat.capital === 0
            ? net > 0
              ? t.profitableNow
              : t.notProfitable
            : flat.breakEvenMonth !== null
              ? t.after(fmtMonths(flat.breakEvenMonth))
              : t.notWithin20}
        </p>
        <p className="mt-1 text-sm text-muted">
          {t.recovering(fmtMoney(flat.capital, c), state.includeCollateral, state.pa && hasNodes(setup))}
        </p>
      </div>
      )}
    </div>
  );
}

export function EarningsTab({ state, update, market }: Props) {
  const t = useT().earnings;
  const c = state.currency;
  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
      <div className="space-y-6">
        <p className="text-sm text-muted">
          {t.intro}
        </p>
        <SetupInputs setup={state.a} onChange={(a) => update({ a })} currency={c} market={market} titanId="titan-stake" />
        <div className="space-y-4 border-t border-line pt-5">
          <NumberField
            label={t.collateralPrice}
            suffix={c.toUpperCase()}
            step={0.001}
            value={state.collateralPrice ?? Number((market.price ?? 0).toFixed(4))}
            onChange={(n) => update({ collateralPrice: n })}
            hint={
              state.collateralPrice === null ? (
                market.price === null ? t.noPriceYet : t.usingToday
              ) : (
                <button type="button" className="underline" onClick={() => update({ collateralPrice: null })}>
                  {t.useToday}
                </button>
              )
            }
          />
          <Toggle
            label={t.countCollateral}
            checked={state.includeCollateral}
            onChange={(v) => update({ includeCollateral: v })}
            hint={t.countCollateralHint}
          />
        </div>
        <div className="border-t border-line pt-5">
          <ParallelAssetsSettings state={state} update={update} />
        </div>
        <div className="border-t border-line pt-5">
          <Toggle
            label={t.compare}
            checked={state.compare}
            onChange={(v) => update({ compare: v })}
          />
        </div>
        {state.compare && (
          <div className="border-t border-line pt-5">
            <h3 className="mb-3 text-lg font-semibold">{t.setupB}</h3>
            <SetupInputs setup={state.b} onChange={(b) => update({ b })} currency={c} market={market} />
          </div>
        )}
      </div>

      <div className="space-y-6">
      <div className={state.compare ? "grid gap-10 xl:grid-cols-2" : ""}>
        <Results
          state={state}
          setup={state.a}
          market={market}
          title={state.compare ? t.setupA : undefined}
          compact={state.compare}
        />
        {state.compare && <Results state={state} setup={state.b} market={market} title={t.setupB} compact />}
      </div>
      {(hasNodes(state.a) || (state.compare && hasNodes(state.b))) && <ParallelAssetsNote state={state} />}
      </div>
    </div>
  );
}
