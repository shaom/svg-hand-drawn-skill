(function () {
  function createSvgHanddrawPlayer(target, options) {
    const host = typeof target === "string" ? document.querySelector(target) : target;
    if (!host) {
      throw new Error("SVG player host not found");
    }

    const settings = {
      svgMarkup: "",
      speed: 1,
      ...options,
    };

    if (!settings.svgMarkup || typeof settings.svgMarkup !== "string") {
      throw new Error("svgMarkup is required");
    }

    host.innerHTML = `
      <div class="scribe-player">
        <div class="scribe-stage">
          <div class="scribe-svg-host"></div>
        </div>
        <div class="scribe-controls">
          <div class="scribe-progress-row">
            <span class="scribe-mini-label">进度</span>
            <input class="scribe-progress" type="range" min="0" max="1000" step="1" value="0" />
            <span class="scribe-value scribe-progress-value">0%</span>
          </div>
          <div class="scribe-control-row">
            <div class="scribe-transport">
              <button class="scribe-play" type="button">
                <span class="scribe-play-icon">▶</span>
                <span class="scribe-play-label">播放</span>
              </button>
            </div>
            <div class="scribe-speed-card">
              <div class="scribe-speed-row">
                <label class="scribe-mini-label">速度</label>
                <input class="scribe-speed" type="range" min="0.25" max="10" step="0.05" value="${Number(settings.speed).toFixed(2)}" />
                <span class="scribe-value scribe-speed-value">${Number(settings.speed).toFixed(2)}x</span>
              </div>
            </div>
            <div class="scribe-status">待播放</div>
            <div class="scribe-time">00:00 / 00:00</div>
          </div>
        </div>
      </div>
    `;

    const svgHost = host.querySelector(".scribe-svg-host");
    svgHost.innerHTML = settings.svgMarkup.trim();
    const svg = svgHost.querySelector("svg");
    if (!svg) {
      throw new Error("svgMarkup did not contain an <svg> root node");
    }

    const progressRange = host.querySelector(".scribe-progress");
    const progressValue = host.querySelector(".scribe-progress-value");
    const speedRange = host.querySelector(".scribe-speed");
    const speedValue = host.querySelector(".scribe-speed-value");
    const playButton = host.querySelector(".scribe-play");
    const playIcon = host.querySelector(".scribe-play-icon");
    const playLabel = host.querySelector(".scribe-play-label");
    const statusEl = host.querySelector(".scribe-status");
    const timeEl = host.querySelector(".scribe-time");

    const strokes = [...svg.querySelectorAll("[data-draw]")];
    const fills = [...svg.querySelectorAll("[data-fill]")];
    const timings = [];

    let speed = Number(settings.speed) || 1;
    let totalPathDuration = 0;
    let playhead = 0;
    let playing = false;
    let lastFrame = 0;
    let raf = 0;

    const fillDelay = Number(settings.fillDelay || 220);
    const fillStagger = Number(settings.fillStagger || 120);
    const fillDuration = Number(settings.fillDuration || 280);
    const strokeGap = Number(settings.strokeGap || 60);

    function formatPercent(value) {
      return `${Math.round(value * 100)}%`;
    }

    function formatClock(ms) {
      const totalSeconds = Math.max(0, Math.round(ms / 1000));
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = totalSeconds % 60;
      return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }

    function totalDuration() {
      return totalPathDuration + fillDelay + Math.max(0, fills.length - 1) * fillStagger + fillDuration + 120;
    }

    function prepare() {
      let cursor = 0;
      strokes.forEach((node) => {
        const length = typeof node.getTotalLength === "function" ? node.getTotalLength() : 800;
        const duration = Number(node.dataset.duration || 760);
        node.style.strokeDasharray = length.toFixed(2);
        node.style.strokeDashoffset = length.toFixed(2);
        node.style.visibility = "visible";
        timings.push({ node, length, start: cursor, duration, end: cursor + duration });
        cursor += duration + strokeGap;
      });
      totalPathDuration = cursor;
    }

    function setStaticPreview() {
      strokes.forEach((node) => {
        node.style.visibility = "visible";
        if (typeof node.getTotalLength === "function") {
          const length = node.getTotalLength();
          node.style.strokeDasharray = length.toFixed(2);
          node.style.strokeDashoffset = "0";
        }
      });
      fills.forEach((node) => {
        node.style.opacity = node.dataset.targetOpacity || "1";
        node.style.visibility = "visible";
      });
      updateProgress(0);
    }

    function resetScene() {
      strokes.forEach((node) => {
        const length = typeof node.getTotalLength === "function" ? node.getTotalLength() : 800;
        node.style.strokeDasharray = length.toFixed(2);
        node.style.strokeDashoffset = length.toFixed(2);
        node.style.visibility = "visible";
      });
      fills.forEach((node) => {
        node.style.opacity = "0";
        node.style.visibility = "visible";
      });
    }

    function updateProgress(ratio) {
      const clamped = Math.max(0, Math.min(1, ratio));
      progressRange.value = String(Math.round(clamped * 1000));
      progressValue.textContent = formatPercent(clamped);
      timeEl.textContent = `${formatClock(playhead)} / ${formatClock(totalDuration())}`;
    }

    function render(timeMs) {
      const t = Math.max(0, Math.min(timeMs, totalDuration()));
      resetScene();

      timings.forEach((item) => {
        if (t <= item.start) return;
        const progress = Math.min(Math.max((t - item.start) / item.duration, 0), 1);
        const drawLength = item.length * progress;
        item.node.style.strokeDashoffset = (item.length - drawLength).toFixed(2);
      });

      const fillBase = totalPathDuration + fillDelay;
      fills.forEach((node, index) => {
        const start = fillBase + index * fillStagger;
        if (t < start) return;
        const progress = Math.min(Math.max((t - start) / fillDuration, 0), 1);
        node.style.opacity = String((Number(node.dataset.targetOpacity || 1)) * progress);
      });

      updateProgress(t / totalDuration());
      return t;
    }

    function stop() {
      playing = false;
      lastFrame = 0;
      playIcon.textContent = "▶";
      playLabel.textContent = "播放";
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function frame(now) {
      if (!playing) return;
      if (!lastFrame) lastFrame = now;
      const delta = now - lastFrame;
      lastFrame = now;
      playhead = Math.min(playhead + delta * speed, totalDuration());
      render(playhead);
      if (playhead >= totalDuration()) {
        stop();
        statusEl.textContent = "播放完成";
        playIcon.textContent = "↺";
        playLabel.textContent = "重播";
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    playButton.addEventListener("click", () => {
      if (playing) {
        stop();
        statusEl.textContent = "已暂停";
        return;
      }

      if (playhead >= totalDuration()) {
        playhead = 0;
        render(0);
      }

      playing = true;
      playIcon.textContent = "❚❚";
      playLabel.textContent = "暂停";
      statusEl.textContent = "正在播放";
      lastFrame = 0;
      raf = requestAnimationFrame(frame);
    });

    speedRange.addEventListener("input", (event) => {
      speed = Number(event.target.value);
      speedValue.textContent = `${speed.toFixed(2)}x`;
    });

    progressRange.addEventListener("input", (event) => {
      playhead = totalDuration() * (Number(event.target.value) / 1000);
      render(playhead);
      statusEl.textContent = playing ? "正在播放" : "已定位到当前进度";
    });

    prepare();
    setStaticPreview();

    return {
      play() {
        if (!playing) playButton.click();
      },
      pause() {
        if (playing) playButton.click();
      },
      seek(ratio) {
        playhead = totalDuration() * Math.max(0, Math.min(1, ratio));
        render(playhead);
        statusEl.textContent = "已定位到当前进度";
      },
      setSpeed(value) {
        speed = Math.max(0.25, Math.min(10, Number(value) || 1));
        speedRange.value = String(speed);
        speedValue.textContent = `${speed.toFixed(2)}x`;
      },
      destroy() {
        if (raf) cancelAnimationFrame(raf);
        host.innerHTML = "";
      },
    };
  }

  window.createSvgHanddrawPlayer = createSvgHanddrawPlayer;
})();
