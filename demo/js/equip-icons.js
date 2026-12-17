/* 装备图标：水墨金箔 3D 浮雕十槽 SVG（共享单份 defs，挂 XY.EquipIcon） */
XY.EquipIcon = (() => {
  function arcDots(cx, cy, r, n, a0, a1, rad, attr) {
    let s = '';
    for (let i = 0; i < n; i++) {
      const a = (a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180;
      s += `<circle cx="${(cx + r * Math.cos(a)).toFixed(1)}" cy="${(cy + r * Math.sin(a)).toFixed(1)}" r="${rad}" ${attr}/>`;
    }
    return s;
  }

  const DEFS = '<svg class="eq-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>'
    + '<linearGradient id="eqInk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#332b24"/><stop offset="1" stop-color="#12100e"/></linearGradient>'
    + '<linearGradient id="eqGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4DC9E"/><stop offset="1" stop-color="#A9793A"/></linearGradient>'
    + '<linearGradient id="eqJade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A8C8B0"/><stop offset="1" stop-color="#4E7A68"/></linearGradient>'
    + '<filter id="eqSh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="1.5" dy="1.5" stdDeviation="0" flood-color="#0F0D0B" flood-opacity=".38"/></filter>'
    + '</defs></svg>';

  const ICONS = {
    head: `<g filter="url(#eqSh)" stroke="#E0B457" stroke-width="1.2" stroke-linejoin="round">
<path d="M12 48 Q10 55 13 60 M52 48 Q54 55 51 60" fill="none" stroke="#A8322A" stroke-width="2.4" stroke-linecap="round"/>
<path d="M14 46 L18 26 L26 34 L32 12 L38 34 L46 26 L50 46 Z" fill="url(#eqInk)"/>
<path d="M32 12 L38 34 L32 34 Z" fill="#0d0b0a" opacity=".6" stroke="none"/>
<rect x="14" y="44" width="36" height="7" rx="2" fill="#241F1B"/>
<path d="M14 44 H50" stroke="#F4DC9E" stroke-width="1.4"/>
<circle cx="32" cy="23" r="3.6" fill="#A8322A" stroke="#E0B457" stroke-width="1"/>
<circle cx="31" cy="22" r="1.1" fill="#fff" opacity=".85" stroke="none"/>
</g>`,
    body: `<g filter="url(#eqSh)">
<path d="M13 24 Q18 15 25 21 H39 Q46 15 51 24 L48 55 H16 Z" fill="url(#eqInk)" stroke="#D9A94F" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M18 34 H46 M18 42 H46 M18 50 H46" stroke="#D9A94F" stroke-width=".9" opacity=".5"/>
<path d="M25 21 L32 36 L39 21" fill="none" stroke="#E0B457" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M26 21 L32 33" stroke="#A8322A" stroke-width="3.4" stroke-linecap="round"/>
<path d="M13 26 Q10 40 12 55 M51 26 Q54 40 52 55" fill="none" stroke="#B89455" stroke-width="1.3" opacity=".8"/>
<path d="M17 30 Q15 40 17 52" fill="none" stroke="#fff" stroke-width="1" opacity=".14"/>
</g>`,
    shoe: `<g filter="url(#eqSh)">
<path d="M22 14 H35 V40 H42 Q54 38 56 46 Q56 53 46 53 H17 V20 Q17 14 22 14 Z" fill="url(#eqInk)" stroke="#E3B75B" stroke-width="1.3" stroke-linejoin="round"/>
<path d="M45 41 Q53 39 59 31 Q55 43 47 46 Z" fill="#7FA88C" opacity=".7" stroke="#E3B75B" stroke-width=".9"/>
<path d="M17 53 H50" stroke="#E3B75B" stroke-width="2"/>
<rect x="20" y="13" width="18" height="5" rx="2" fill="#2c2520" stroke="#E3B75B" stroke-width="1"/>
<path d="M25 22 V38" stroke="#fff" stroke-width="1" opacity=".16"/>
<circle cx="49" cy="46" r="1.6" fill="#E3B75B" opacity=".8"/>
</g>`,
    weapon: `<g transform="rotate(-45 32 32)" filter="url(#eqSh)">
<rect x="29" y="5" width="6" height="54" rx="2.5" fill="#241F1B" stroke="#F0C96A" stroke-width="1.2"/>
<rect x="28.2" y="21" width="7.6" height="22" fill="#A8302A"/>
<path d="M29 25 H35 M29 39 H35" stroke="#F0C96A" stroke-width="1" opacity=".8"/>
<rect x="26.5" y="5" width="11" height="9" rx="2.5" fill="url(#eqGold)" stroke="#F0C96A" stroke-width="1"/>
<rect x="26.5" y="50" width="11" height="9" rx="2.5" fill="url(#eqGold)" stroke="#F0C96A" stroke-width="1"/>
<path d="M31 19 V45" stroke="#fff" stroke-width="1.2" opacity=".28"/>
</g>`,
    neck: `<g filter="url(#eqSh)">
${arcDots(32, 24, 15, 12, 15, 165, 2.8, 'fill="#221E1B" stroke="#DDA94D" stroke-width=".8"')}
<circle cx="32" cy="39" r="3.1" fill="#B23A2E" stroke="#DDA94D" stroke-width=".8"/>
<path d="M32 42 V47" stroke="#DDA94D" stroke-width="1.6"/>
<path d="M32 46 Q38 50 36 57 Q32 59 28 57 Q26 50 32 46 Z" fill="#B23A2E" stroke="#DDA94D" stroke-width="1.1"/>
<circle cx="32" cy="9" r="2.6" fill="none" stroke="#DDA94D" stroke-width="1.4"/>
${arcDots(32, 24, 15, 4, 30, 150, 1, 'fill="#fff" opacity=".55"')}
</g>`,
    ring: `<g filter="url(#eqSh)">
<path fill-rule="evenodd" d="M14 36 a18 13 0 1 0 36 0 a18 13 0 1 0 -36 0 Z M22 36 a10 6 0 1 1 20 0 a10 6 0 1 1 -20 0 Z" fill="url(#eqJade)" stroke="#EBC97F" stroke-width="1.3"/>
<path d="M14 36 Q16 24 32 22 Q48 24 50 36 Q46 26 32 25 Q18 26 14 36 Z" fill="#8FB8A0" opacity=".95"/>
<path d="M17 30 Q24 25.5 34 25" fill="none" stroke="#fff" stroke-width="1.2" opacity=".45" stroke-linecap="round"/>
<path d="M26 24.5 Q32 21 38 24.5" fill="none" stroke="#EBC97F" stroke-width="1.1" opacity=".8"/>
<path d="M24 40 Q28 44 34 44" fill="none" stroke="#1E1B18" stroke-width="1" opacity=".35"/>
</g>`,
    ring2: `<g filter="url(#eqSh)">
<path fill-rule="evenodd" d="M17 41 a15 11 0 1 0 30 0 a15 11 0 1 0 -30 0 Z M24 41 a8 5.4 0 1 1 16 0 a8 5.4 0 1 1 -16 0 Z" fill="url(#eqGold)" stroke="#F8E3AE" stroke-width="1.3"/>
<path d="M22 30 L27 17 L37 17 L42 30 L32 37 Z" fill="#B23A2E" stroke="#F4DC9E" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M27 17 L32 24 L37 17" fill="none" stroke="#F4DC9E" stroke-width="1.1" opacity=".85"/>
<circle cx="32" cy="28" r="3" fill="#E45B4A" stroke="#FBEBC1" stroke-width=".9"/>
<path d="M20 37 Q22 31 31 30" fill="none" stroke="#fff" stroke-width="1.1" opacity=".45" stroke-linecap="round"/>
<path d="M25 45 Q30 48 36 47" fill="none" stroke="#3A2A12" stroke-width="1" opacity=".35"/>
</g>`,
    relic: `<g filter="url(#eqSh)">
<path d="M28 12 H36 Q35 20 39 24 Q47 30 45 42 Q43 55 32 56 Q21 55 19 42 Q17 30 25 24 Q29 20 28 12 Z" fill="url(#eqInk)" stroke="#F2D389" stroke-width="1.3" stroke-linejoin="round"/>
<path d="M26 13 H38" stroke="#C99A43" stroke-width="3" stroke-linecap="round"/>
<path d="M24 36 Q32 32 40 36" fill="none" stroke="#F2D389" stroke-width="1.1" opacity=".75"/>
<path d="M26 43 Q32 40 38 43" fill="none" stroke="#F2D389" stroke-width=".9" opacity=".6"/>
<path d="M34 51 Q37 54 35 58 Q32 59 31 56 Q31 52 34 51 Z" fill="#B23A2E"/>
<path d="M22 38 Q20 46 25 52" fill="none" stroke="#fff" stroke-width="1" opacity=".2"/>
</g>`,
    mount: `<g filter="url(#eqSh)">
<path d="M38 10 Q50 8 52 16" fill="none" stroke="#D9A94F" stroke-width="2.2" stroke-linecap="round"/>
<path d="M42 13 Q48 13 50 19" fill="none" stroke="#D9A94F" stroke-width="1.8" stroke-linecap="round"/>
<path d="M24 12 Q15 18 17 32 Q22 22 27 18 Z" fill="#B23A2E" stroke="#241F1B" stroke-width=".9" stroke-linejoin="round"/>
<path d="M28 8 L18 12 L20 22 L16 36 Q14 46 14 56 L34 56 Q34 42 36 36 L48 38 Q54 36 54 30 L48 24 Q44 18 38 16 L32 16 Z" fill="#F2EADA" stroke="#241F1B" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M38 17 L48 24" fill="none" stroke="#241F1B" stroke-width=".9" opacity=".45"/>
<circle cx="40" cy="25" r="1.8" fill="#241F1B"/>
<circle cx="51" cy="31" r="1.2" fill="#241F1B"/>
<path d="M46 34 Q41 44 40 52" fill="none" stroke="#D9A94F" stroke-width="1.6" stroke-linecap="round"/>
<path d="M33 22 Q38 20 44 21" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".6"/>
</g>`,
    pet: `<g filter="url(#eqSh)">
<path d="M46 44 Q56 42 54 34" fill="none" stroke="#201C19" stroke-width="3" stroke-linecap="round"/>
<circle cx="17" cy="31" r="5.2" fill="url(#eqInk)" stroke="#E8BC5E" stroke-width=".9"/>
<circle cx="47" cy="31" r="5.2" fill="url(#eqInk)" stroke="#E8BC5E" stroke-width=".9"/>
<circle cx="32" cy="34" r="14" fill="url(#eqInk)" stroke="#E8BC5E" stroke-width="1"/>
<path d="M20 28 Q32 23 44 28" fill="none" stroke="#E8BC5E" stroke-width="3.2" stroke-linecap="round"/>
<circle cx="26" cy="36" r="1.8" fill="#fff"/><circle cx="38" cy="36" r="1.8" fill="#fff"/>
<path d="M27 43 Q32 46 37 43" fill="none" stroke="#B0392C" stroke-width="1.8" stroke-linecap="round"/>
<circle cx="40" cy="50" r="7.5" fill="#B0392C" stroke="#E8BC5E" stroke-width="1.1"/>
<ellipse cx="37.5" cy="47.5" rx="2" ry="1.4" fill="#fff" opacity=".4"/>
</g>`
  };

  const cache = new Map();
  function html(slot) {
    if (!ICONS[slot]) return '';
    if (!cache.has(slot)) {
      cache.set(slot, `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g transform="translate(4,4) scale(0.875)">${ICONS[slot]}</g></svg>`);
    }
    return cache.get(slot);
  }
  return { html, defs: () => DEFS, slots: Object.keys(ICONS) };
})();
