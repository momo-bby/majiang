console.log("mahjong loaded");

const SEATS = ["east", "south", "west", "north"];
const SEAT_NAMES = {
  east: "东家",
  south: "南家",
  west: "西家",
  north: "北家",
};
const TURN_SECONDS = 15;
let countdownTimer = null;

function createWall() {
  const wall = [];
  let id = 1;

  const numberNames = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
  const suits = [
    { type: "wan", label: "万" },
    { type: "tong", label: "筒" },
    { type: "tiao", label: "条" },
  ];
  const honors = [
    { type: "feng", values: ["东", "南", "西", "北"] },
    { type: "jian", values: ["中", "发", "白"] },
  ];

  suits.forEach((suit) => {
    numberNames.forEach((numberName, index) => {
      for (let copy = 0; copy < 4; copy += 1) {
        wall.push({
          id,
          type: suit.type,
          value: index + 1,
          name: `${numberName}${suit.label}`,
        });
        id += 1;
      }
    });
  });

  honors.forEach((group) => {
    group.values.forEach((value) => {
      for (let copy = 0; copy < 4; copy += 1) {
        wall.push({
          id,
          type: group.type,
          value,
          name: value,
        });
        id += 1;
      }
    });
  });

  return wall;
}

function createGame() {
  const wall = createWall();
  const players = {};

  SEATS.forEach((seat) => {
    const handSize = seat === "east" ? 17 : 16;
    players[seat] = {
      seat,
      name: SEAT_NAMES[seat],
      hand: wall.splice(0, handSize),
      discards: [],
    };
  });

  return {
    seats: SEATS,
    dealer: "east",
    currentTurn: "east",
    secondsLeft: TURN_SECONDS,
    wall,
    players,
  };
}

function getNextSeat(seat) {
  const index = SEATS.indexOf(seat);
  return SEATS[(index + 1) % SEATS.length];
}

function discardTile(seat, tileIndex) {
  const game = window.Mahjong.currentGame;

  if (!game || game.currentTurn !== seat) {
    return;
  }

  const player = game.players[seat];
  if (!player || player.hand.length === 0) {
    return;
  }

  const discardIndex = typeof tileIndex === "number" ? tileIndex : player.hand.length - 1;
  const tile = player.hand.splice(discardIndex, 1)[0];

  if (!tile) {
    return;
  }

  player.discards.push(tile);
  game.currentTurn = getNextSeat(seat);
  game.secondsLeft = TURN_SECONDS;

  renderGame(game);
  startTurnTimer();
}

function autoDiscardCurrentTile() {
  const game = window.Mahjong.currentGame;

  if (!game) {
    return;
  }

  discardTile(game.currentTurn, game.players[game.currentTurn].hand.length - 1);
}

function startTurnTimer() {
  const game = window.Mahjong.currentGame;

  if (!game) {
    return;
  }

  clearInterval(countdownTimer);
  game.secondsLeft = TURN_SECONDS;
  renderGame(game);

  countdownTimer = setInterval(() => {
    game.secondsLeft -= 1;
    renderGame(game);

    if (game.secondsLeft <= 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
      autoDiscardCurrentTile();
    }
  }, 1000);
}

function renderGame(game) {
  const table = document.querySelector("#game-table");

  if (!table) {
    return;
  }

  table.innerHTML = `
    <section class="game-status">
      <div>当前出牌方：${SEAT_NAMES[game.currentTurn]}</div>
      <div>剩余 ${game.secondsLeft} 秒</div>
      <div>剩余牌墙：${game.wall.length} 张</div>
    </section>
    <section class="players">
      ${SEATS.map((seat) => renderPlayer(game, seat)).join("")}
    </section>
  `;

  table.querySelectorAll("[data-east-tile]").forEach((button) => {
    button.addEventListener("click", () => {
      discardTile("east", Number(button.dataset.eastTile));
    });
  });
}

function renderPlayer(game, seat) {
  const player = game.players[seat];
  const isCurrent = game.currentTurn === seat;
  const handHtml =
    seat === "east"
      ? player.hand
          .map(
            (tile, index) =>
              `<button class="tile" type="button" data-east-tile="${index}" ${
                isCurrent ? "" : "disabled"
              }>${tile.name}</button>`
          )
          .join("")
      : `<span class="hand-count">${player.hand.length} 张</span>`;
  const discardsHtml =
    player.discards.length === 0
      ? `<span class="empty">暂无</span>`
      : player.discards.map((tile) => `<span class="discard">${tile.name}</span>`).join("");

  return `
    <article class="player ${isCurrent ? "current" : ""}">
      <h2>${player.name}</h2>
      <div class="hand">${handHtml}</div>
      <div class="discard-area">
        <strong>弃牌：</strong>
        ${discardsHtml}
      </div>
    </article>
  `;
}

function startGame() {
  clearInterval(countdownTimer);
  window.Mahjong.currentGame = createGame();
  renderGame(window.Mahjong.currentGame);
  startTurnTimer();
}

window.Mahjong = {
  createWall,
  createGame,
  startGame,
  discardTile,
  currentGame: null,
};

document.addEventListener("DOMContentLoaded", startGame);
