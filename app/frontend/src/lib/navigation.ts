import type { NavigateFunction } from "react-router-dom";

/**
 * Navigates back to the in-app previous route when history exists,
 * or falls back safely (default "/") when opened directly via deep link.
 */
export function goBackOrHome(
  navigate: NavigateFunction,
  fallbackPath = "/"
): void {
  if (
    typeof window !== "undefined" &&
    window.history.state &&
    typeof window.history.state.idx === "number" &&
    window.history.state.idx > 0
  ) {
    navigate(-1);
  } else {
    navigate(fallbackPath);
  }
}
