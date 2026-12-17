import {pieces, isSpatial} from '../engine/queue-pieces.js';
import {S} from '../engine/snapshot.js';
import {formatMove, notationMove} from '../engine/coordinates.js';
import {subscribeViewAppearance} from './view-appearance.js';
import {createPieceHud} from './piece-hud.js';

const groups = {
  face: [0, 1, 2, 3, 5, 4],
  slice: [6, 7, 8],
  wide: [9, 10, 11, 12, 14, 13],
};

// The HUD reads committed snapshots. Button actions return to the game controller.
export function bindGameHud({$, play, holdPiece, names, getState}) {
  let mode = 'face';
  const moveButtons = [];
  const {queueShapes,refresh:refreshHud}=createPieceHud($);
  $('holdPiece').onclick=holdPiece;
  function refreshPiecePreviews() {
    const state = getState();
    if (state) refreshHud(state[S.PIECE],state[S.HELD],state.subarray(S.QUEUE,S.QUEUE+5));
  }
  subscribeViewAppearance((id, field) => {
    if (id === 'active' && (!field || field === 'palette')) refreshPiecePreviews();
  });

  for (let m = 0; m < 30; m++) {
    const b = document.createElement("button");
    b.className = "move" + (notationMove(m) >= 15 ? " prime" : "");
    b.textContent = formatMove(m, "′");
    b.dataset.move = m;
    b.addEventListener("click", () => play(m));
    moveButtons.push(b);
  }
  function selectMode(next) {
    mode = next;
    document.querySelectorAll("[data-mode]").forEach((b) => {
      const selected = b.dataset.mode === mode;
      b.setAttribute("aria-selected", String(selected));
      b.tabIndex = selected ? 0 : -1;
    });
    $("moves").setAttribute("aria-labelledby", `tab-${mode}`);
    $("moves").replaceChildren(
      ...groups[mode].map((m) => {
        const pair = document.createElement("div");
        pair.className = "move-pair";
        pair.append(moveButtons[notationMove(m)], moveButtons[notationMove(m + 15)]);
        return pair;
      }),
    );
    $("moves").style.gridTemplateColumns = `repeat(${groups[mode].length},1fr)`;
  }
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.onclick = () => selectMode(b.dataset.mode);
    b.onkeydown = (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const modes = Object.keys(groups),
        i = modes.indexOf(mode),
        next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? 2
              : (i + (e.key === "ArrowRight" ? 1 : 2)) % 3;
      selectMode(modes[next]);
      $(`tab-${mode}`).focus();
    };
  });

  function render(state, busy, message) {
    $("fragmentBadge").hidden = !state[S.FLOATING_COUNT];
    $("fragmentBadge").textContent =
      `${state[S.FLOATING_COUNT]} freed cubies${state[S.REBUILD_PENDING] ? " · rebuilding" : ""}`;
    const p = state[S.PIECE];
    refreshPiecePreviews();
    $("holdStatus").textContent = state[S.HOLD_USED]
      ? "After placement"
      : state[S.HELD]
        ? "Swap"
        : "Empty";
    $("holdPiece").setAttribute(
      "aria-label",
      `Hold / swap: ${names[state[S.HELD]] || "empty"}${state[S.HOLD_USED] ? ", available after placement" : ""}`,
    );
    $("pieceName").textContent = names[p];
    $("target").setAttribute("aria-label", `${names[p]} tetromino`);
    const edges = pieces[p-1].surfaceInventory[1],
      corners = pieces[p-1].surfaceInventory[2];
    $("inventory").textContent =
      `${p<=6 ? 1 : pieces[p-1].surfaceInventory[0]} center(s), ${edges} edge(s), ${corners} corner(s)`;

    $("score").textContent = state[S.SCORE].toLocaleString();
    $("pieces").textContent = state[S.PIECES];
    $("clears").textContent = state[S.CLEARS];
    $("capacity").value = state[S.OCCUPIED_COUNT];
    $("capacity").textContent = `${state[S.OCCUPIED_COUNT]} of 27 cells occupied`;
    $("capacity").setAttribute(
      "aria-valuetext",
      `${state[S.OCCUPIED_COUNT]} of 27 cells occupied`,
    );
    $("capacityLabel").textContent = `${state[S.OCCUPIED_COUNT]} / 27 cells`;
    $("undo").disabled = busy || !state[S.UNDO_COUNT];
    $("new").disabled = busy;
    $("emptyStack").hidden = !!state[S.OCCUPIED_COUNT];
    let wins = 0;
    moveButtons.forEach((b, m) => {
      const win = !!(state[S.WINNING_MOVES] & (1 << m));
      wins += win;
      b.classList.toggle("winning", win);
      b.disabled = busy || !!state[S.OVER] || !!state[S.PENDING_FACES];
      const label = `${formatMove(m, " prime")}${win ? " — places the current piece" : ""}`;
      b.setAttribute("aria-label", label);
      b.title = label;
    });
    document.querySelectorAll("[data-mode]").forEach((b) => {
      const n = groups[b.dataset.mode].reduce(
        (n, m) =>
          n +
          !!(state[S.WINNING_MOVES] & (1 << m)) +
          !!(state[S.WINNING_MOVES] & (1 << (m + 15))),
        0,
      );
      b.querySelector("span").textContent = n ? `${n} ✓` : "";
    });
    $("hint").textContent = state[S.PENDING_FACES]
      ? "Choose a placement, or undo to keep turning."
      : state[S.OVER]
        ? "Top out. Undo a turn or start a new game."
        : wins
          ? `${wins} winning turn${wins === 1 ? "" : "s"} available. Look for ✓ in any tab.`
          : "Keep turning. A ✓ will mark a move that places this piece.";
    $("message").textContent = state[S.PENDING_FACES]
      ? "This piece has multiple placements. Choose where to place it."
      : state[S.OVER]
        ? "Top out: no face, surface, or internal placement fits."
        : message || ((state[S.ACTIVE]&(1<<13)) ? "Core choice: use the arrows to preview an orientation, then Place here." : isSpatial(p) ? `Build ${names[p]} around the core.` : `Build ${names[p]} on any free face.`);
  }

  function setBusy(state, value) {
    moveButtons.forEach(
      (b) => (b.disabled = value || !!state[S.OVER] || !!state[S.PENDING_FACES]),
    );
  }

  selectMode('face');
  return {queueShapes, render, selectMode, setBusy};
}
