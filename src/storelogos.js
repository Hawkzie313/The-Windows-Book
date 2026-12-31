/* =========================================================
   THE WINDOWS BOOK — which store a game is from
   Small signs in each store's own colors, drawn here (no pictures to load): TwbStores.icon('Steam').
   ========================================================= */
(function () {
  const T = (t, size, w, y, fill, extra) => `<text x="12" y="${y}" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-weight="900" font-size="${size}" textLength="${w}" lengthAdjust="spacingAndGlyphs" fill="${fill}" ${extra || ''}>${t}</text>`;
  const bg = (c) => `<rect x=".5" y=".5" width="23" height="23" rx="6" fill="${c}"/>`;
  const D = {
    steam: bg('#173a5e') + '<path d="M.5 12.800L8.300 16l5-4.300" fill="none" stroke="#fff" stroke-width="3.600" stroke-linejoin="round"/><circle cx="8.300" cy="16" r="3.200" fill="#fff"/><circle cx="8.300" cy="16" r="1.700" fill="#173a5e"/><circle cx="15.800" cy="9" r="4.700" fill="#fff"/><circle cx="15.800" cy="9" r="3.100" fill="#173a5e"/><circle cx="15.800" cy="9" r="2.100" fill="#fff"/>',
    epic: bg('#1c1c1f') + '<path d="M4.500 3h15v14.600L12 21.500l-7.500-3.900z" fill="#fff"/>' + T('EPIC', 7, 12, 10.6, '#1c1c1f') + '<path d="M7 13h10v1.300H7zM8.500 15.700h7L12 17.600z" fill="#1c1c1f"/>',
    gog: bg('#7b2f8e') + T('GOG', 9, 17, 15.2, '#fff'),
    ea: bg('#ff4747') + T('EA', 13, 16, 16.8, '#fff', 'font-style="italic"'),
    bnet: bg('#0b2f6b') + [0, 60, 120].map((a) => `<ellipse cx="12" cy="12" rx="9" ry="3.900" fill="none" stroke="#4db8ff" stroke-width="1.700" transform="rotate(${a} 12 12)"/>`).join('') + '<circle cx="12" cy="12" r="1.500" fill="#fff"/>',
    ubi: bg('#0a5fd6') + '<path d="M4.600 14.200A7.800 7.800 0 1 1 12 19.800a5.600 5.600 0 0 1-5.600-5.600A4.700 4.700 0 0 1 11.100 9.500a3.700 3.700 0 0 1 3.700 3.700 2.700 2.700 0 0 1-2.700 2.700" fill="none" stroke="#fff" stroke-width="1.900" stroke-linecap="round"/>',
    ms: bg('#f3f3f3') + '<path d="M4.500 4.500h7v7h-7z" fill="#f25022"/><path d="M12.500 4.500h7v7h-7z" fill="#7fba00"/><path d="M4.500 12.500h7v7h-7z" fill="#00a4ef"/><path d="M12.500 12.500h7v7h-7z" fill="#ffb900"/>',
    xbox: bg('#107c10') + '<circle cx="12" cy="12" r="8.500" fill="#fff"/><path d="M6 6.500c3 .5 9 6.500 11.500 12M18 6.500c-3 .5-9 6.500-11.500 12" fill="none" stroke="#107c10" stroke-width="2.600"/>',
    other: bg('#5a5f6b') + '<path d="M7 9h10a3 3 0 0 1 3 3.200l-.4 3a1.800 1.800 0 0 1-3.200.7L15 14.500H9l-1.400 1.400a1.800 1.800 0 0 1-3.200-.7l-.4-3A3 3 0 0 1 7 9z" fill="#fff"/>'
  };
  const RE = [[/steam/i, 'steam'], [/epic/i, 'epic'], [/gog/i, 'gog'], [/battle\.?net|bnet|blizzard/i, 'bnet'], [/ubi/i, 'ubi'], [/xbox/i, 'xbox'], [/microsoft/i, 'ms'], [/^ea\b|origin/i, 'ea']];
  const of = (n) => (RE.find(([r]) => r.test(String(n || ''))) || [0, 'other'])[1];
  window.TwbStores = Object.freeze({ icon: (n, cls) => `<svg class="st-ico ${cls || ''}" viewBox="0 0 24 24" role="img" aria-label="${String(n || 'Other').replace(/[&<>"]/g, '')}"><title>${String(n || 'Other').replace(/[&<>"]/g, '')}</title>${D[of(n)]}</svg>` });
})();
