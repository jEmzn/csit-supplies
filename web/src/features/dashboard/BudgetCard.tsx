"use client";

import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { ApiError, errorMessage } from "@/api/client";
import { api } from "@/api/endpoints";
import type { DashboardSummary, FundSource } from "@/api/types";
import { FUND_SOURCE_LABEL, FUND_SOURCES } from "@/constants/status-labels";
import { Modal } from "@/components/patterns/AppDialog";
import { TextField } from "@/components/patterns/FormFields";
import { CardSection } from "@/components/patterns/PageSections";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { COMMON_TEXT } from "@/constants/common";
import { DASHBOARD_TEXT } from "@/constants/dashboard";
import { THAI_MONTHS_SHORT, toBuddhistYear } from "@/lib/date";
import { fiscalYearLabel, formatBaht } from "@/lib/fiscal-year";
import { cn } from "@/lib/cn";
import { filterNumericInput } from "@/lib/number-input";

type BudgetSummary = DashboardSummary["budget"];
type FundTotal = BudgetSummary["funds"][number];

/** มูลค่าการเบิกของปีงบปัจจุบันเทียบงบประมาณ แยก 2 แหล่งเงิน + ปุ่มตั้งงบ (หัวหน้าภาควิชา) */
export function BudgetCard({ budget }: { budget: BudgetSummary }) {
  const [editing, setEditing] = useState(false);
  const label = fiscalYearLabel(budget.fiscalYear);
  const maxMonth = Math.max(1, ...budget.months.map((m) => m.issuedValue));
  const [state, revenue] = FUND_SOURCES.map((f) => budget.funds.find((x) => x.fundSource === f)!);
  const diff = state.spent - revenue.spent;

  return (
    <CardSection
      title={DASHBOARD_TEXT.budgetTitle(label)}
      className="min-w-0"
      actions={
        <Button size="sm" variant="outline" onClick={() => setEditing(true)} data-testid="budget-edit">
          <Pencil aria-hidden />
          {budget.amount === null ? DASHBOARD_TEXT.setBudget : DASHBOARD_TEXT.editBudget}
        </Button>
      }
    >
      <p className="-mt-2 mb-3 text-sm text-muted">{DASHBOARD_TEXT.budgetHint}</p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-3" data-testid="budget-summary">
          <div className="grid gap-3 sm:grid-cols-2">
            <FundBox fund={state} />
            <FundBox fund={revenue} />
          </div>
          <p className="rounded-md bg-primary-50 px-3 py-2 text-sm" data-testid="fund-difference">
            {diff === 0
              ? DASHBOARD_TEXT.fundsEqual
              : DASHBOARD_TEXT.fundDifference(FUND_SOURCE_LABEL[diff > 0 ? "STATE_BUDGET" : "REVENUE"], formatBaht(Math.abs(diff)))}
          </p>
          {budget.unspecifiedSpent > 0 && (
            <p className="text-sm text-muted" data-testid="fund-unspecified">{DASHBOARD_TEXT.unspecifiedFund(formatBaht(budget.unspecifiedSpent))}</p>
          )}
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-sm font-medium text-muted">{DASHBOARD_TEXT.monthlyValue}</p>
          <ul className="grid h-32 grid-cols-12 items-end gap-1" data-testid="budget-months">
            {budget.months.map((m, i) => {
              const month = THAI_MONTHS_SHORT[m.month - 1];
              // keep the tooltip inside the card at both ends of the chart
              const align = i < 2 ? "left-0" : i > 9 ? "right-0" : "left-1/2 -translate-x-1/2";
              return (
                <li key={`${m.year}-${m.month}`} className="group flex h-full flex-col items-center justify-end gap-1" aria-label={DASHBOARD_TEXT.monthValueLabel(month, formatBaht(m.issuedValue))} data-testid="budget-month">
                  <span className="relative w-full rounded-t-sm bg-primary-600 group-hover:bg-accent-500" style={{ height: `${(m.issuedValue / maxMonth) * 100}%`, minHeight: m.issuedValue > 0 ? 2 : 0 }} aria-hidden>
                    <span
                      className={cn("pointer-events-none invisible absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-md bg-primary-900 px-2 py-1 text-xs text-surface shadow-pop group-hover:visible", align)}
                      data-testid="budget-month-tooltip"
                    >
                      {month} {toBuddhistYear(m.year)}
                      <span className="block font-semibold tabular-nums">{formatBaht(m.issuedValue)}</span>
                    </span>
                  </span>
                  <span className="text-[10px] leading-none text-muted sm:text-xs" aria-hidden>{month}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-sm text-muted">{DASHBOARD_TEXT.spentTotal(formatBaht(budget.spent))}</p>
        </div>
      </div>
      {editing && <BudgetDialog budget={budget} onClose={() => setEditing(false)} />}
    </CardSection>
  );
}

/** งบ / ใช้ไป / คงเหลือ ของ 1 แหล่งเงิน */
function FundBox({ fund }: { fund: FundTotal }) {
  const percent = fund.budget ? Math.round((fund.spent / fund.budget) * 100) : null;
  const over = fund.remaining !== null && fund.remaining < 0;
  return (
    <section className="grid content-start gap-2 rounded-md border border-line p-3" data-testid={`fund-${fund.fundSource}`}>
      <h3 className="font-semibold">{FUND_SOURCE_LABEL[fund.fundSource]}</h3>
      <dl className="grid gap-1 text-sm [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:gap-x-3">
        <div>
          <dt className="text-muted">{DASHBOARD_TEXT.budgetAmount}</dt>
          <dd className="font-semibold tabular-nums" data-testid="fund-budget">{fund.budget === null ? DASHBOARD_TEXT.unknownBudget : formatNumberBaht(fund.budget)}</dd>
        </div>
        <div>
          <dt className="text-muted">{DASHBOARD_TEXT.spent}</dt>
          <dd className="font-semibold tabular-nums" data-testid="fund-spent">{formatNumberBaht(fund.spent)}</dd>
        </div>
        <div>
          <dt className="text-muted">{over ? DASHBOARD_TEXT.overBudget : DASHBOARD_TEXT.remaining}</dt>
          <dd className={cn("font-semibold tabular-nums", fund.remaining === null ? "" : over ? "text-danger-700" : "text-success-700")} data-testid="fund-remaining">
            {fund.remaining === null ? "-" : formatNumberBaht(Math.abs(fund.remaining))}
          </dd>
        </div>
      </dl>
      {percent === null ? (
        <p className="rounded-md bg-warning-50 px-2 py-1 text-xs text-warning-700" data-testid="fund-missing">{DASHBOARD_TEXT.noFundBudget}</p>
      ) : (
        <div>
          <div
            className="h-2.5 overflow-hidden rounded-full bg-primary-50"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(percent, 100)}
            aria-label={`${FUND_SOURCE_LABEL[fund.fundSource]} ${DASHBOARD_TEXT.usedPercent(percent)}`}
          >
            <div className={cn("h-full rounded-full", over ? "bg-danger-600" : percent >= 80 ? "bg-accent-500" : "bg-primary-600")} style={{ width: `${Math.min(percent, 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted">{DASHBOARD_TEXT.usedPercent(percent)}</p>
        </div>
      )}
    </section>
  );
}

const moneyFormat = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatNumberBaht = (v: number) => moneyFormat.format(v);
const budgetAmountPattern = "(?:[0-9]+(?:\\.[0-9]{0,2})?|\\.[0-9]{1,2})";

function BudgetDialog({ budget, onClose }: { budget: BudgetSummary; onClose: () => void }) {
  const client = useQueryClient();
  const formId = useId();
  const current = (f: FundSource) => budget.funds.find((x) => x.fundSource === f)?.budget ?? "";
  const save = useMutation({
    mutationFn: (input: { stateBudget: number | null; revenue: number | null }) => api.setBudget(budget.fiscalYear, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["dashboard"] });
      void client.invalidateQueries({ queryKey: ["reports", "yearly"] });
      onClose();
    },
  });
  const fieldError = (field: string) => (save.error instanceof ApiError ? save.error.details.find((d) => d.field === field)?.message : undefined);
  const anyFieldError = fieldError("stateBudget") ?? fieldError("revenue");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const data = new FormData(event.currentTarget);
    const amount = (name: string) => {
      const raw = String(data.get(name) ?? "").trim();
      return raw === "" ? null : Number(raw);
    };
    save.mutate({ stateBudget: amount("stateBudget"), revenue: amount("revenue") });
  }

  return (
    <Modal open size="sm" title={DASHBOARD_TEXT.budgetDialogTitle(fiscalYearLabel(budget.fiscalYear))} description={DASHBOARD_TEXT.budgetFieldHint} busy={save.isPending} onClose={onClose} testId="budget-dialog" footer={
      <>
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>{COMMON_TEXT.cancel}</Button>
        <Button type="submit" form={formId} loading={save.isPending}>{DASHBOARD_TEXT.saveBudget}</Button>
      </>
    }>
      <form id={formId} onSubmit={submit} className="grid gap-3">
        {FUND_SOURCES.map((fund) => {
          const field = fund === "STATE_BUDGET" ? "stateBudget" : "revenue";
          return (
            <TextField key={fund} label={DASHBOARD_TEXT.fundBudgetField(FUND_SOURCE_LABEL[fund])} name={field}
              inputMode="decimal" pattern={budgetAmountPattern} defaultValue={current(fund)}
              hint={DASHBOARD_TEXT.leaveBlankIfUnknown} error={fieldError(field)}
              onChange={(event) => filterNumericInput(event.currentTarget, true)} />
          );
        })}
        {save.isError && !anyFieldError && <Alert variant="destructive">{errorMessage(save.error)}</Alert>}
      </form>
    </Modal>
  );
}
