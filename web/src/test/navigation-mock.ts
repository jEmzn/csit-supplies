import { vi } from "vitest";

/** Controllable stand-in for `next/navigation` in unit tests. */
export const router = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

export const navState = {
  pathname: "/",
  params: {} as Record<string, string>,
  search: new URLSearchParams(),
};

export function resetNav() {
  router.push.mockReset();
  router.replace.mockReset();
  navState.pathname = "/";
  navState.params = {};
  navState.search = new URLSearchParams();
}

export const useRouter = () => router;
export const usePathname = () => navState.pathname;
export const useParams = () => navState.params;
export const useSearchParams = () => navState.search;
