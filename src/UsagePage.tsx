import { useState } from "react";
import { ChartColumn } from "lucide-react";
import {
  charge,
  currencies,
  reported,
  summarize,
  type RequestRow,
  type Charge,
} from "../shared/usage";
import type { AgentTask, Locale } from "../shared/types";
import { studioText } from "./studio-i18n";
import { translate } from "./i18n";

type Props = {
  routing?: React.ReactNode;
  tasks: AgentTask[];
  locale: Locale;
  onChanged: () => Promise<void>;
  onError: (e: unknown) => void;
};
const format = (locale: Locale, n: number) =>
  n.toLocaleString(locale, { maximumFractionDigits: 12 });
function Invoice({
  row,
  locale,
  onChanged,
  onError,
}: Omit<Props, "tasks"> & { row: RequestRow }) {
  const { taskId, stepId, index, meter, finished } = row;
  const s = (key: Parameters<typeof studioText>[1]) => studioText(locale, key);
  const original = reported(meter),
    invoice = charge(meter.invoice);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState(invoice?.amount.toString() ?? "");
  const [currency, setCurrency] = useState(
    invoice?.currency ?? original?.currency ?? "USD",
  );
  const api = window.leenflow;
  async function save(value: Charge | null) {
    if (!api || busy || !finished) return;
    setBusy(true);
    try {
      await api.setInvoice(taskId, stepId, index, value);
      await onChanged();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="usage-request"
      onSubmit={(e) => {
        e.preventDefault();
        if (amount) void save({ currency, amount: Number(amount) });
      }}
    >
      <small>
        {new Date(row.time).toLocaleString(locale)} · {stepId.slice(0, 8)} #
        {index + 1} · ↓ {meter.input ?? "—"} ↑ {meter.output ?? "—"} ·{" "}
        {meter.durationMs ?? "—"} ms
      </small>
      <div className="studio-row">
        <span>
          {s("reported")}:{" "}
          {original
            ? `${original.currency} ${format(locale, original.amount)}`
            : "—"}
        </span>
        {invoice && (
          <strong>
            {s("invoice")}: {invoice.currency} {format(locale, invoice.amount)}
          </strong>
        )}
      </div>
      {finished && (
        <div className="studio-row">
          <label>
            {s("invoice")}{" "}
            <input
              type="number"
              min="0"
              max="999999999"
              step="any"
              required
              disabled={busy}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <select
            aria-label={s("currency")}
            disabled={busy}
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Charge["currency"])}
          >
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button disabled={busy || !amount || !api}>
            {translate(locale, "save")}
          </button>
          {invoice && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void save(null)}
            >
              {s("reset")}
            </button>
          )}
        </div>
      )}
    </form>
  );
}
function Details({
  rows,
  ...props
}: Omit<Props, "tasks"> & { rows: RequestRow[] }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const pages = Math.ceil(rows.length / 10);
  const current = Math.min(page, pages - 1);
  return (
    <details
      className="invoice-detail"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>{studioText(props.locale, "billing")}</summary>
      {open &&
        rows
          .slice(current * 10, current * 10 + 10)
          .map((row) => (
            <Invoice
              key={JSON.stringify([row.stepId, row.index, row.meter.invoice])}
              row={row}
              {...props}
            />
          ))}
      {pages > 1 && (
        <div className="studio-row">
          <button disabled={!current} onClick={() => setPage(current - 1)}>
            ←
          </button>
          {current + 1} / {pages}
          <button
            disabled={current + 1 >= pages}
            onClick={() => setPage(current + 1)}
          >
            →
          </button>
        </div>
      )}
    </details>
  );
}
export function UsagePage({ routing, tasks, locale, onChanged, onError }: Props) {
  const [filter, setFilter] = useState("");
  const groups = summarize(tasks);
  const s = (key: Parameters<typeof studioText>[1]) => studioText(locale, key);
  const visible = groups.filter((g) =>
    `${g.model} ${g.name}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const total = visible.reduce((a, g) => a + g.count, 0);
  return (
    <div className="page-content usage-page">
      <header className="page-title">
        <div>
          <h1>
            <ChartColumn size={24} /> {s("usage")}
          </h1>
          <p>{s("metrics")}</p>
        </div>
      </header>
      {routing}
      <div className="studio-row">
        <input
          type="search"
          aria-label={translate(locale, "model")}
          placeholder={translate(locale, "model")}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <strong>
          {s("requests")} · {format(locale, total)}
        </strong>
      </div>
      {!visible.length && (
        <p className="empty-state">{translate(locale, "noHistory")}</p>
      )}
      {visible.map((group) => {
        const ratio = (n: number) =>
          n === group.count ? "" : ` (${n}/${group.count})`;
        const stat = (value: { value: number; n: number }, mean = false) =>
          value.n
            ? `${format(locale, mean ? Math.round(value.value / value.n) : value.value)}${ratio(value.n)}`
            : "—";
        const cost = group.covered
          ? group.costs
              .map(([code, amount]) => `${code} ${format(locale, amount)}`)
              .join(" · ") + ratio(group.covered)
          : "—";
        return (
          <article className="studio-sheet usage-group" key={group.id}>
            <div className="studio-row">
              <strong>
                {group.name} · {group.model}
              </strong>
              <small>
                {s("requests")} · {format(locale, group.count)}
              </small>
            </div>
            <dl>
              {[
                [s("tokens"), stat(group.total)],
                ["Token ↓ / ↑", `${stat(group.input)} / ${stat(group.output)}`],
                [s("latency"), stat(group.first, true)],
                [s("duration"), stat(group.duration, true)],
                [s("cost"), cost],
              ].map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <Details
              rows={group.rows}
              locale={locale}
              onChanged={onChanged}
              onError={onError}
            />
          </article>
        );
      })}
    </div>
  );
}
