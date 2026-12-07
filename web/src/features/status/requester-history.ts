import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { bangkokParts, toYearMonthKey } from "@/lib/date";

export const EMPTY_HISTORY_FILTERS = { search: "", status: "", month: "" };
export type HistoryFilters = typeof EMPTY_HISTORY_FILTERS;

type Page<Item> = { items: Item[]; total: number; page: number; pageSize: number };
type HistoryItem = { id: number; status: string };

const PAGE_SIZE = 20;
const SEARCH_PAGE_SIZE = 100;

export function hasHistoryFilters(filters: HistoryFilters) {
  return Boolean(filters.search.trim() || filters.status || filters.month);
}

async function loadHistory<Item extends HistoryItem>(load: (page: number, pageSize: number) => Promise<Page<Item>>) {
  const items = new Map<number, Item>();
  let result = await load(1, SEARCH_PAGE_SIZE);
  for (;;) {
    for (const item of result.items) items.set(item.id, item);
    if (result.page * result.pageSize >= result.total) return [...items.values()];
    result = await load(result.page + 1, SEARCH_PAGE_SIZE);
  }
}

export function useRequesterHistory<Item extends HistoryItem>({
  key, load, filters = EMPTY_HISTORY_FILTERS, getDate, getSearchText,
}: {
  key: string;
  load: (page: number, pageSize: number) => Promise<Page<Item>>;
  filters?: HistoryFilters;
  getDate: (item: Item) => string;
  getSearchText: (item: Item) => string;
}) {
  const [pagination, setPagination] = useState({ filters, page: 1 });
  const page = pagination.filters === filters ? pagination.page : 1;
  const setPage = (next: number) => setPagination({ filters, page: next });
  const filtered = hasHistoryFilters(filters);
  const list = useQuery({
    queryKey: [key, "mine", page],
    queryFn: () => load(page, PAGE_SIZE),
    enabled: !filtered,
    placeholderData: (previous) => previous,
  });
  const history = useQuery({
    queryKey: [key, "mine-search"],
    queryFn: () => loadHistory(load),
    enabled: filtered,
  });
  if (!filtered) return { query: list, data: list.data, setPage, filtered };

  const text = filters.search.trim().normalize().toLocaleLowerCase("th");
  const matches = history.data?.filter((item) => {
    if (filters.status && item.status !== filters.status) return false;
    if (filters.month) {
      const date = bangkokParts(getDate(item));
      if (!date || toYearMonthKey(date.year, date.month) !== filters.month) return false;
    }
    return !text || getSearchText(item).normalize().toLocaleLowerCase("th").includes(text);
  });
  const current = Math.min(page, Math.max(1, Math.ceil((matches?.length ?? 0) / PAGE_SIZE)));
  const data = matches && {
    items: matches.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
    total: matches.length,
    page: current,
    pageSize: PAGE_SIZE,
  };
  return { query: history, data, setPage, filtered };
}
