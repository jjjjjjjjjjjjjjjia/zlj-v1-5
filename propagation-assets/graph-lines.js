(() => {
  const iconInset = 13; // The 24px icon box plus 1px of stroke clearance.

  function path(source, target, startInset = iconInset, endInset = iconInset, progress = 1) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    // Project onto the facing edge (or corner) of each square icon box.
    const extent = Math.max(Math.abs(dx), Math.abs(dy));
    if (!Number.isFinite(extent) || extent <= startInset + endInset) return "";

    const start = startInset / extent;
    const end = endInset / extent;
    const x1 = source.x + dx * start;
    const y1 = source.y + dy * start;
    const x2 = x1 + (target.x - dx * end - x1) * progress;
    const y2 = y1 + (target.y - dy * end - y1) * progress;
    const bend = Math.min(14, Math.hypot(x2-x1,y2-y1)*.055);
    const length = Math.hypot(dx,dy);
    const cx = (x1+x2)/2 - dy/length*bend;
    const cy = (y1+y2)/2 + dx/length*bend;
    return `M${x1},${y1} Q${cx},${cy} ${x2},${y2}`;
  }

  let started = false, progress = 1, redraw;

  function introduce(graph, draw) {
    redraw = draw;
    if (started) return;
    started = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const start = performance.now();
    progress = 0;
    function animate(now) {
      const time = Math.min(1, (now-start)/180);
      progress = Math.max(0,time);
      redraw();
      if (time < 1) requestAnimationFrame(animate);
    }
    requestAnimationFrame(animate);
  }

  window.ArchiveGraphLines = { path, introduce, get progress() { return progress; } };
})();
