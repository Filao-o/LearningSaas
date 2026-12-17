/**
 * Fork addition (web-design-guidelines: "autoFocus sparingly — desktop only"):
 * focusing a field on load opens the on-screen keyboard and hides the page on a
 * phone. Focus automatically only when the primary pointer is a mouse or trackpad.
 */
export const autoFocusOnDesktopOnly = (): boolean =>
	typeof window === "undefined" || typeof window.matchMedia !== "function" || !window.matchMedia("(pointer: coarse)").matches;
