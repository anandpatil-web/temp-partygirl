/**
 * ChapterProgress — a thin line along the bottom with a marker per chapter.
 * Markers are buttons that jump to the start of their chapter.
 */
export class ChapterProgress {
  constructor(container, { chapters, timeline, onJump, finale = true }) {
    this.withFinale = finale;
    this.root = document.createElement('nav');
    this.root.className = 'progress';
    this.root.setAttribute('aria-label', 'Chapters');
    this.root.innerHTML = `<p class="progress__label" aria-live="polite"></p><div class="progress__track"><i class="progress__fill"></i></div>`;
    container.appendChild(this.root);
    this.label = this.root.querySelector('.progress__label');
    this.fill = this.root.querySelector('.progress__fill');
    this.track = this.root.querySelector('.progress__track');
    this.onJump = onJump;
    this.setChapters(chapters, timeline);
  }

  setChapters(chapters, timeline) {
    this.chapters = chapters;
    this.track.querySelectorAll('button').forEach((b) => b.remove());
    const all = this.withFinale ? [...chapters, { id: 'finale', number: '08', title: 'The Finale', start: timeline.endTime }] : [...chapters];
    this.all = all;
    for (const ch of all) {
      const px = ch.id === 'finale' ? timeline.videoPx : timeline.scrollAt(ch.start);
      const b = document.createElement('button');
      b.dataset.t = ch.start;
      b.type = 'button';
      b.className = 'progress__mark';
      b.style.left = `${(px / timeline.totalPx) * 100}%`;
      b.setAttribute('aria-label', `Chapter ${ch.number}: ${ch.title}`);
      b.innerHTML = `<span>${ch.number}</span>`;
      b.addEventListener('click', () => this.onJump(ch.start, px));
      this.track.appendChild(b);
    }
  }

  update(progress, t, inFinale) {
    this.fill.style.transform = `scaleX(${progress.toFixed(4)})`;
    let cur = this.all[0];
    if (inFinale && this.withFinale) cur = this.all[this.all.length - 1];
    else for (const ch of this.all) if (t >= ch.start - 0.01) cur = ch;
    const text = `${cur.number} — ${cur.title}`;
    if (this.label.textContent !== text) this.label.textContent = text;
    this.track.querySelectorAll('.progress__mark').forEach((m, i) => m.classList.toggle('is-current', this.all[i] === cur));
  }
}
