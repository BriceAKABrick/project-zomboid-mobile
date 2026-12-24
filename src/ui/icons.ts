const s = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  door: s('<path d="M5 21V3h11v18M3 21h18M12.5 12v1.5"/>'), lock: s('<path d="M5 11h14v9H5zM8 11V7.5a4 4 0 0 1 8 0V11M12 14.5v2.5"/>'), window: s('<path d="M4 3h16v18H4zM4 12h16M12 3v18"/>'),
  smash: s('<path d="M4 3h16v18H4zM13 3l-3 6 4 2-5 4 3 6M10 9 4 8M14 11l6-2"/>'), climb: s('<path d="M14.5 4.5a1.6 1.6 0 1 0 .01 0M3 21h7v-6h8M8 12l4-4 4 3 3-2M12 8l-1 7"/>'), light: s('<path d="M9 18h6M10 21h4M8.5 15C6.500 13.500 5.500 11.500 5.500 9.500a6.500 6.500 0 0 1 13 0c0 2-1 4-3 5.500z"/>'),
  run: s('<path d="M15 4.200a1.500 1.500 0 1 0 .01 0M5 12l3-4 5 1-2 6 4 2-1 5M11 15l-2 3H4M13 9l2 3h4"/>'), sneak: s('<path d="M17 6.500a2 2 0 1 0 .01 0M14.500 11 8 11.500 5.500 17H11l-1 4H6M8.500 11.500 13 15.500l3.500-.5M11 17l3 4h3"/>'), torch: s('<path d="M3.500 17.500 10 11l3 3-6.500 6.500zM9 9.500 11.500 7l5.500 5.500L14.500 15zM15.500 4l.5-1.500M19 6.500 21 4.500M20 10l1.500-.5"/>'),
  menu: s('<path d="M5 7h14M5 12h14M5 17h14"/>'),
};
export const SHIELD = `<svg viewBox="0 0 100 108" aria-hidden="true"><path d="M50 3 96 34v69H4V34z" fill="#e0ac2b"/><path d="M50 10 90 37.500V97H10V37.500z" fill="#24394f"/><g fill="#e0ac2b"><path d="M20 46h15q12 0 12 12v16q0 12-12 12H20zM30 55v22h3q4 0 4-4V59q0-4-4-4z"/><path d="M80 60H70v-1q0-4-4-4t-4 4v14q0 4 4 4t4-4v-2h10v3q0 13-14 13T52 74V58q0-13 14-13t14 13z"/></g><path d="M12 92 34 80l5 6 20-19 6 5 24-20" stroke="#0f1712" stroke-width="2.600" fill="none"/></svg>`;
