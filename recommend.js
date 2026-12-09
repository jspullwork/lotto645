// 번호 추천 로직 — index.html(브라우저)과 weekly-notify.mjs(Node)가 함께 사용
(function (root) {
  'use strict';
  const N = 45;
  const range1 = (n) => Array.from({ length: n }, (_, i) => i + 1);

  function maxRun(nums) {
    let best = 1, cur = 1;
    for (let i = 1; i < nums.length; i++) { cur = nums[i] === nums[i - 1] + 1 ? cur + 1 : 1; best = Math.max(best, cur); }
    return best;
  }

  // pool에서 무작위로 k개 뽑기 (부분 셔플)
  function sample(pool, k) {
    const p = [...pool];
    for (let i = 0; i < k; i++) { const j = i + Math.floor(Math.random() * (p.length - i)); [p[i], p[j]] = [p[j], p[i]]; }
    return p.slice(0, k);
  }

  // 사람들이 많이 고르는 조합이 아닌지 검사 (당첨 시 나눠 갖는 인원을 줄이기 위함)
  function isUnpopular(nums, pastSet) {
    if (nums.every((n) => n <= 31)) return false;          // 생일 번호(1~31)만으로 된 조합
    if (maxRun(nums) >= 3) return false;                   // 3연속 이상
    const d = nums[1] - nums[0];
    if (nums.every((n, i) => !i || n - nums[i - 1] === d)) return false; // 등간격 (5, 10, 15 …)
    const dec = [0, 0, 0, 0, 0], row = Array(7).fill(0), col = Array(7).fill(0);
    for (const n of nums) {
      if (++dec[Math.min(4, Math.floor((n - 1) / 10))] >= 4) return false; // 같은 번호대 4개 이상
      if (++row[Math.floor((n - 1) / 7)] >= 4) return false;               // 용지(7칸) 가로줄 몰림
      if (++col[(n - 1) % 7] >= 4) return false;                           // 용지 세로줄 몰림
    }
    return !pastSet.has(nums.join(','));                   // 역대 1등 조합
  }

  // draws: [{ nums: [6개 오름차순] }, ...]
  // 게임마다 후보를 여러 개 뽑아, 앞선 게임과 번호가 가장 덜 겹치는 조합을 고름
  function recommend(draws, games, opt = {}) {
    const fixed = [...(opt.fixed || [])];
    const excluded = new Set(opt.excluded || []);
    const pool = range1(N).filter((n) => !fixed.includes(n) && !excluded.has(n));
    if (pool.length + fixed.length < 6) return [];
    const pastSet = new Set(draws.map((d) => d.nums.join(',')));
    const used = Array(N + 1).fill(0), out = [], seen = new Set();
    for (let g = 0; g < games; g++) {
      let best = null, bestScore = Infinity, found = 0;
      for (let t = 0; t < 20000 && found < 300; t++) {
        const nums = [...fixed, ...sample(pool, 6 - fixed.length)].sort((a, b) => a - b);
        if (seen.has(nums.join(',')) || !isUnpopular(nums, pastSet)) continue;
        found++;
        const score = nums.reduce((s, n) => s + used[n] * used[n], 0) + Math.random() * 0.5;
        if (score < bestScore) { best = nums; bestScore = score; }
      }
      if (!best) break;
      seen.add(best.join(',')); out.push(best); best.forEach((n) => used[n]++);
    }
    return out;
  }

  root.LottoRecommend = { maxRun, isUnpopular, recommend };
})(globalThis);
