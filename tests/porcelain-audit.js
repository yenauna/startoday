// Actual rendered controls, including lazily loaded tabs and native dialog content.
export function auditPorcelain() {
  const issues = [];
  const visible = element => {
    const style = getComputedStyle(element), box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
  };
  const label = element => element.tagName.toLowerCase() + '.' + [...element.classList].join('.');
  const probe = document.createElement('span');
  probe.hidden = true;
  document.body.append(probe);
  const tokenColor = (element, property, token) => {
    probe.style.cssText = '';
    probe.style[property] = getComputedStyle(element).getPropertyValue(token).trim();
    return getComputedStyle(probe)[property];
  };
  const checkbox = 'input[type="checkbox"]:not(:where([role="switch"],.toggle,.switch,[data-custom-switch],.student-choice-chip input,.choice-chip input,.switch input,.toggle input))';
  const selections = [
    [checkbox, 'backgroundColor', '--st-focus', '::before'],
    ['.tools-board>.tools-canvas', 'backgroundImage', '--nebula-glass'],
    ['.review-inbox-row.is-selected', 'backgroundColor', '--st-selected-bg'],
    ['.review-inbox-row.is-selected,.title-icon-option[aria-pressed=true],.notice-source-card.is-selected', 'borderTopColor', '--st-selected-border'],
    ['.title-icon-option[aria-pressed=true],.notice-source-card.is-selected,.schedule-unified .schedule-calendar-panel .day.selected-day', 'backgroundColor', '--st-selected-bg'],
    ['.survey-reason-tag-group[data-reason-group=comfortable] .survey-reason-tag:not(.is-selected)', 'backgroundColor', '--st-choice-bg'],
    ['.group-buy-badge', 'backgroundColor', '--st-lavender-bg'],
    ['.group-buy-progress', 'accentColor', '--st-focus'],
    ['.title-icon-picker summary,.student-home-village .student-calendar-controls button', 'borderTopColor', '--st-control-edge'],
    ['.notice-calendar .is-selected', 'borderTopColor', '--st-pressed-edge'],
    ['.notice-calendar .is-selected', 'backgroundColor', '--st-pressed-bg'],
    ['.title-icon-grid', 'borderTopColor', '--nebula-edge'],
    ['.student-home-village>.student-card>.student-card-title', 'borderBottomColor', '--nebula-edge'],
    ['.slide-action:not(.is-done) .slide-action-thumb', 'color', '--st-focus']
  ];
  for (const [selector, property, token, pseudo] of selections) for (const element of document.querySelectorAll(selector)) {
    if (!visible(element) || element.closest('.slide-action.is-ready')) continue;
    const actual = getComputedStyle(element, pseudo || null)[property], expected = tokenColor(element, property, token);
    if (actual !== expected) issues.push({type: 'porcelain-control-drift', element: label(element), property, actual, expected});
  }
  probe.remove();
  const rgba = value => {
    const numbers = value.match(/[\d.]+/g)?.map(Number);
    return numbers?.length >= 3 ? [...numbers.slice(0, 3), numbers[3] ?? 1] : [255, 255, 255, 0];
  };
  const composite = (top, bottom) => [...top.slice(0, 3).map((n, i) => n * top[3] + bottom[i] * (1 - top[3])), 1];
  const luminance = color => color.slice(0, 3).reduce((sum, n, i) => {
    n /= 255;
    return sum + (n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i];
  }, 0);
  const text = '.record-head .record-meta :is(small,.record-created-time,.record-updated-time),.subject-badge,.calendar-task small,.notice-calendar small';
  for (const element of document.querySelectorAll(text)) {
    if (!visible(element) || !element.textContent.trim()) continue;
    const style = getComputedStyle(element), layers = [];
    let parent = element, unsupported = false;
    while (parent) {
      const bg = getComputedStyle(parent);
      if (bg.backgroundImage !== 'none') { unsupported = true; break; }
      const color = rgba(bg.backgroundColor);
      if (color[3]) layers.push(color);
      if (color[3] === 1) break;
      parent = parent.parentElement;
    }
    if (unsupported) continue;
    const background = layers.reverse().reduce((base, color) => composite(color, base), [255, 255, 255, 1]);
    const values = [luminance(composite(rgba(style.color), background)), luminance(background)].sort((a, b) => a - b);
    const ratio = (values[1] + .05) / (values[0] + .05);
    if (ratio < 4.5) issues.push({type: 'porcelain-text-contrast', element: label(element), text: element.textContent.trim().slice(0, 24), ratio});
  }
  return issues;
}
