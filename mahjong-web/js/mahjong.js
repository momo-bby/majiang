console.log("mahjong loaded");

const SEATS = ["east", "south", "west", "north"];
const SEAT_NAMES = {
  east: "东家",
  south: "南家",
  west: "西家",
  north: "北家",
};
const TURN_SECONDS = 15;
const NUMBER_TYPES = ["wan", "tong", "tiao"];
const FLOWER_NAMES = ["梅", "兰", "竹", "菊", "春", "夏", "秋", "冬"];
let countdownTimer = null;
let aiTimer = null;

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
        wall.push({ id, type: suit.type, value: index + 1, name: `${numberName}${suit.label}` });
        id += 1;
      }
    });
  });

  honors.forEach((group) => {
    group.values.forEach((value) => {
      for (let copy = 0; copy < 4; copy += 1) {
        wall.push({ id, type: group.type, value, name: value === "白" ? "白板" : value });
        id += 1;
      }
    });
  });

  FLOWER_NAMES.forEach((name) => {
    wall.push({ id, type: "hua", value: name, name });
    id += 1;
  });

  return wall;
}

function createGame() {
  const wall = shuffleTiles(createWall());
  const caishen = pickCaishen(wall);
  const players = {};

  SEATS.forEach((seat) => {
    const handSize = seat === "east" ? 17 : 16;
    players[seat] = {
      seat,
      name: SEAT_NAMES[seat],
      hand: wall.splice(0, handSize),
      discards: [],
      melds: [],
      flowers: [],
      isMenqing: true,
      lastDrawTile: null,
      lastDiscardTile: null,
      lastAction: "deal",
      lastWinType: "",
      initialCaishenCount: 0,
      currentTai: 0,
    };
  });

  const game = {
    seats: SEATS,
    dealer: "east",
    currentTurn: "east",
    phase: "discard",
    secondsLeft: TURN_SECONDS,
    wall,
    caishen,
    pendingAction: null,
    lastDiscard: null,
    discardCount: 0,
    result: null,
    turnCount: 1,
    players,
  };

  SEATS.forEach((seat) => {
    replaceFlowers(game, seat);
    players[seat].initialCaishenCount = countCaishen(players[seat].hand, game);
  });

  return game;
}

function shuffleTiles(tiles) {
  const result = tiles.slice();

  for (let index = result.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    const tile = result[index];
    result[index] = result[randomIndex];
    result[randomIndex] = tile;
  }

  return result;
}

function pickCaishen(wall) {
  const candidates = wall.filter((tile) => !isFlower(tile));
  const tile = candidates[Math.floor(Math.random() * candidates.length)];
  return { type: tile.type, value: tile.value, name: tile.name };
}

function getCaishen(game) {
  return game ? game.caishen : null;
}

function isCaishen(tile, game) {
  return Boolean(tile && game && game.caishen && sameTile(tile, game.caishen));
}

function isFlower(tile) {
  return Boolean(tile && (tile.type === "hua" || isWhiteTile(tile)));
}

function getNextSeat(seat) {
  const index = SEATS.indexOf(seat);
  return SEATS[(index + 1) % SEATS.length];
}

function getOtherSeats(seat) {
  return SEATS.filter((item) => item !== seat);
}

function drawTile(game, seat, fromTail) {
  const player = game.players[seat];
  const tile = fromTail ? game.wall.pop() : game.wall.shift();

  if (!player || !tile) {
    game.phase = "ended";
    return null;
  }

  if (isFlower(tile)) {
    player.flowers.push(tile);
    player.lastAction = "flower";
    return drawTile(game, seat, true);
  }

  player.hand.push(tile);
  player.lastDrawTile = tile;
  player.lastAction = fromTail ? "kongDraw" : "draw";
  return tile;
}

function replaceFlowers(game, seat) {
  const player = game.players[seat];
  let replaced = true;

  while (replaced) {
    replaced = false;
    for (let index = player.hand.length - 1; index >= 0; index -= 1) {
      if (isFlower(player.hand[index])) {
        player.flowers.push(player.hand.splice(index, 1)[0]);
        drawTile(game, seat, true);
        replaced = true;
      }
    }
  }
}

function discardTile(seat, tileIndex) {
  const game = window.Mahjong.currentGame;

  if (!game || game.phase !== "discard" || game.currentTurn !== seat || game.result) {
    return false;
  }

  clearAllTimers();
  const player = game.players[seat];
  const discardIndex = typeof tileIndex === "number" ? tileIndex : player.hand.length - 1;
  const tile = player.hand.splice(discardIndex, 1)[0];

  if (!tile) {
    return false;
  }

  player.discards.push(tile);
  player.lastDiscardTile = tile;
  player.lastAction = "discard";
  game.lastDiscard = { seat, tile };
  const discardWinType = getDiscardWinType(game, seat);
  game.discardCount += 1;
  game.secondsLeft = TURN_SECONDS;

  afterDiscard(game, seat, tile, discardWinType);
  return true;
}

function afterDiscard(game, seat, tile, discardWinType) {
  const winSeats = getOtherSeats(seat).filter((targetSeat) => canWinWithTile(game, targetSeat, tile));
  const kongSeats = getOtherSeats(seat).filter((targetSeat) => canMingKong(game, targetSeat, tile));
  const pengSeats = getOtherSeats(seat).filter((targetSeat) => canPeng(game, targetSeat, tile));
  const nextSeat = getNextSeat(seat);
  const chiSeats = canChi(game, nextSeat, tile) ? [nextSeat] : [];

  if (winSeats.length || kongSeats.length || pengSeats.length || chiSeats.length) {
    game.phase = "action";
    game.pendingAction = { discarder: seat, tile, winSeats, kongSeats, pengSeats, chiSeats, winType: discardWinType };
    renderGame(game);
    handleAiAction();
    return;
  }

  game.currentTurn = nextSeat;
  game.phase = "draw";
  handleTurn();
}

function handleTurn() {
  const game = window.Mahjong.currentGame;

  if (!game || game.result || game.phase === "ended") {
    renderGame(game);
    return;
  }

  clearAllTimers();

  if (game.phase === "draw") {
    const tile = drawTile(game, game.currentTurn, false);

    if (!tile) {
      endGameByWall(game);
      return;
    }

    game.phase = "discard";
    updateSelfDrawWinType(game, game.currentTurn);
  }

  game.secondsLeft = TURN_SECONDS;
  renderGame(game);

  if (game.currentTurn === "east") {
    startTurnTimer();
    return;
  }

  aiTimer = setTimeout(playAiTurn, 1000);
}

function getDiscardWinType(game, discarder) {
  if (game.discardCount === 0 && discarder === game.dealer) {
    return "地胡";
  }

  return "点炮";
}

function updateSelfDrawWinType(game, seat) {
  const player = game.players[seat];

  if (countCaishen(player.hand, game) >= 4) {
    player.lastWinType = "四财神杀猪";
  } else if (canWin(game, seat)) {
    if (player.lastAction === "kongDraw") {
      player.lastWinType = "杠上开花";
    } else {
      player.lastWinType = isLastWallTile(game) ? "海底捞月" : "自摸";
    }
  }
}

function playAiTurn() {
  const game = window.Mahjong.currentGame;

  if (!game || game.result || game.phase !== "discard") {
    return;
  }

  const seat = game.currentTurn;

  if (canWin(game, seat)) {
    winGame(game, seat, game.players[seat].lastWinType || "自摸");
    return;
  }

  const kong = getAvailableSelfKongs(game, seat)[0];
  if (kong) {
    performSelfKong(seat, kong);
    return;
  }

  discardTile(seat, game.players[seat].hand.length - 1);
}

function startTurnTimer() {
  const game = window.Mahjong.currentGame;

  if (!game || game.phase !== "discard" || game.result) {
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

function autoDiscardCurrentTile() {
  const game = window.Mahjong.currentGame;

  if (!game || game.result) {
    return;
  }

  discardTile(game.currentTurn, game.players[game.currentTurn].hand.length - 1);
}

function handleAiAction() {
  const game = window.Mahjong.currentGame;

  if (!game || game.phase !== "action" || !game.pendingAction) {
    return;
  }

  const action = game.pendingAction;
  const aiWinSeat = action.winSeats.find((seat) => seat !== "east");
  const aiKongSeat = action.kongSeats.find((seat) => seat !== "east");
  const aiPengSeat = action.pengSeats.find((seat) => seat !== "east");
  const aiChiSeat = action.chiSeats.find((seat) => seat !== "east");
  const eastHasAction =
    action.winSeats.includes("east") ||
    action.kongSeats.includes("east") ||
    action.pengSeats.includes("east") ||
    action.chiSeats.includes("east");

  if (eastHasAction) {
    renderGame(game);
    return;
  }

  aiTimer = setTimeout(() => {
    if (aiWinSeat) {
      winGame(game, aiWinSeat, action.winType || "点炮");
    } else if (aiKongSeat) {
      performMingKong(aiKongSeat);
    } else if (aiPengSeat) {
      performPeng(aiPengSeat);
    } else if (aiChiSeat) {
      performChi(aiChiSeat);
    } else {
      passAction();
    }
  }, 800);
}

function passAction() {
  const game = window.Mahjong.currentGame;

  if (!game || !game.pendingAction) {
    return;
  }

  const nextSeat = getNextSeat(game.pendingAction.discarder);
  game.pendingAction = null;
  game.currentTurn = nextSeat;
  game.phase = "draw";
  handleTurn();
}

function performPeng(seat) {
  const game = window.Mahjong.currentGame;
  const action = game && game.pendingAction;

  if (!action || !action.pengSeats.includes(seat)) {
    return false;
  }

  const player = game.players[seat];
  const tiles = removeTilesFromHand(player.hand, action.tile, 2);

  removeClaimedDiscard(game, action.discarder, action.tile);
  player.melds.push({ type: "peng", tiles: tiles.concat([action.tile]), from: action.discarder, concealed: false });
  player.isMenqing = false;
  player.lastAction = "peng";
  game.currentTurn = seat;
  game.phase = "discard";
  game.pendingAction = null;
  handleTurn();
  return true;
}

function performChi(seat) {
  const game = window.Mahjong.currentGame;
  const action = game && game.pendingAction;

  if (!action || !action.chiSeats.includes(seat)) {
    return false;
  }

  const player = game.players[seat];
  const chiTiles = findChiTiles(player.hand, action.tile, game);

  if (!chiTiles) {
    return false;
  }

  chiTiles.forEach((tile) => {
    const index = player.hand.indexOf(tile);
    if (index !== -1) player.hand.splice(index, 1);
  });
  removeClaimedDiscard(game, action.discarder, action.tile);
  player.melds.push({
    type: "chi",
    tiles: chiTiles.concat([action.tile]).sort(compareTiles),
    from: action.discarder,
    concealed: false,
  });
  player.isMenqing = false;
  player.lastAction = "chi";
  game.currentTurn = seat;
  game.phase = "discard";
  game.pendingAction = null;
  handleTurn();
  return true;
}

function performMingKong(seat) {
  const game = window.Mahjong.currentGame;
  const action = game && game.pendingAction;

  if (!action || !action.kongSeats.includes(seat)) {
    return false;
  }

  const player = game.players[seat];
  const tiles = removeTilesFromHand(player.hand, action.tile, 3);

  removeClaimedDiscard(game, action.discarder, action.tile);
  player.melds.push({ type: "mingKong", tiles: tiles.concat([action.tile]), from: action.discarder, concealed: false });
  player.isMenqing = false;
  player.lastAction = "mingKong";
  game.currentTurn = seat;
  game.pendingAction = null;
  drawTile(game, seat, true);
  game.phase = "discard";
  handleTurn();
  return true;
}

function performSelfKong(seat, kong) {
  const game = window.Mahjong.currentGame;

  if (!game || game.currentTurn !== seat || game.phase !== "discard") {
    return false;
  }

  const player = game.players[seat];

  if (kong.type === "anKong") {
    const tiles = removeTilesFromHand(player.hand, kong.tile, 4);
    player.melds.push({ type: "anKong", tiles, from: seat, concealed: true });
    player.lastAction = "anKong";
  } else {
    const tileIndex = player.hand.findIndex((tile) => sameTile(tile, kong.tile));
    const tile = player.hand.splice(tileIndex, 1)[0];
    const winSeats = getOtherSeats(seat).filter((targetSeat) => canWinWithTile(game, targetSeat, tile));

    if (winSeats.length) {
      game.phase = "action";
      game.pendingAction = { discarder: seat, tile, winSeats, kongSeats: [], pengSeats: [], chiSeats: [], robKong: true };
      renderGame(game);
      handleAiAction();
      return true;
    }

    kong.meld.type = "buKong";
    kong.meld.tiles.push(tile);
    player.lastAction = "buKong";
  }

  drawTile(game, seat, true);
  game.phase = "discard";
  handleTurn();
  return true;
}

function winGame(game, seat, winType) {
  clearAllTimers();
  const player = game.players[seat];
  player.lastWinType = winType;
  const score = calculateScore(game, seat, winType);

  game.result = {
    seat,
    name: SEAT_NAMES[seat],
    winType,
    score,
  };
  game.phase = "ended";
  renderGame(game);
}

function endGameByWall(game) {
  clearAllTimers();
  game.result = {
    seat: "",
    name: "流局",
    winType: "牌墙已空",
    score: { totalTai: 0, baseTaiItems: [], specialTaiItems: [], winningPattern: null, winType: "流局", seat: "" },
  };
  game.phase = "ended";
  renderGame(game);
}

function canWin(game, seat) {
  const player = game.players[seat];
  return countCaishen(player.hand, game) >= 4 || findWinningPattern(game, seat) !== null;
}

function canWinWithTile(game, seat, tile) {
  const player = game.players[seat];
  return findWinningPatternForPlayer(game, seat, player.hand.concat([tile])) !== null;
}

function findWinningPattern(gameOrHand, seat) {
  if (Array.isArray(gameOrHand)) {
    return findWinningPatternFromTiles(gameOrHand, null);
  }

  const game = gameOrHand;
  return game && game.players[seat] ? findWinningPatternForPlayer(game, seat, game.players[seat].hand) : null;
}

function canWinBasic(hand) {
  return findWinningPatternFromTiles(hand, null) !== null;
}

function findWinningPatternFromTiles(hand, game) {
  if (!Array.isArray(hand) || hand.length !== 17) {
    return null;
  }

  const caishenTiles = game ? hand.filter((tile) => isCaishen(tile, game)) : [];
  const normalTiles = game ? hand.filter((tile) => !isCaishen(tile, game) && !isFlower(tile)) : hand.slice();
  const maxCaishen = caishenTiles.length;
  const sortedTiles = normalTiles.slice().sort(compareTiles);

  for (let pairIndex = 0; pairIndex < sortedTiles.length; pairIndex += 1) {
    const tile = sortedTiles[pairIndex];
    const sameCount = countSameTiles(sortedTiles, tile);
    for (let useCaishen = 0; useCaishen <= Math.min(2, maxCaishen); useCaishen += 1) {
      const needNormal = 2 - useCaishen;
      if (sameCount >= needNormal) {
        const remaining = removeTilesFromArray(sortedTiles, tile, needNormal);
        const groups = findGroupsWithCaishen(remaining, maxCaishen - useCaishen, game);
        if (groups) {
          return completeWinningPattern({
            pair: makePatternGroup("pair", removeTilesFromArray(sortedTiles, tile, needNormal, true), useCaishen, tile),
            groups,
            caishenUsed: useCaishen + countCaishenInPattern(groups),
          });
        }
      }
    }
  }

  if (maxCaishen >= 2) {
    const groups = findGroupsWithCaishen(sortedTiles, maxCaishen - 2, game);
    if (groups) {
      return completeWinningPattern({
        pair: makePatternGroup("pair", [], 2, caishenTiles[0]),
        groups,
        caishenUsed: maxCaishen,
      });
    }
  }

  return null;
}

function findWinningPatternForPlayer(game, seat, handTiles) {
  const player = game.players[seat];
  const meldGroups = player.melds.map((meld) => ({
    type: meld.type === "chi" ? "sequence" : "triplet",
    source: meld.type,
    tiles: meld.tiles,
    caishenUsed: 0,
    target: meld.tiles[0] || null,
  }));
  const remainingGroupCount = 5 - meldGroups.length;

  if (remainingGroupCount < 0 || handTiles.length !== 2 + remainingGroupCount * 3) {
    return null;
  }

  const concealedPattern = findWinningPatternForGroupCount(handTiles, game, remainingGroupCount);
  if (!concealedPattern) {
    return null;
  }

  return completeWinningPattern({
    pair: concealedPattern.pair,
    groups: concealedPattern.groups.concat(meldGroups),
    caishenUsed: concealedPattern.caishenUsed,
  });
}

function findWinningPatternForGroupCount(hand, game, groupCount) {
  const requiredLength = 2 + groupCount * 3;
  if (!Array.isArray(hand) || hand.length !== requiredLength) {
    return null;
  }

  const caishenTiles = game ? hand.filter((tile) => isCaishen(tile, game)) : [];
  const normalTiles = game ? hand.filter((tile) => !isCaishen(tile, game) && !isFlower(tile)) : hand.slice();
  const maxCaishen = caishenTiles.length;
  const sortedTiles = normalTiles.slice().sort(compareTiles);

  for (let pairIndex = 0; pairIndex < sortedTiles.length; pairIndex += 1) {
    const tile = sortedTiles[pairIndex];
    const sameCount = countSameTiles(sortedTiles, tile);
    for (let useCaishen = 0; useCaishen <= Math.min(2, maxCaishen); useCaishen += 1) {
      const needNormal = 2 - useCaishen;
      if (sameCount >= needNormal) {
        const remaining = removeTilesFromArray(sortedTiles, tile, needNormal);
        const groups = findGroupsWithCaishen(remaining, maxCaishen - useCaishen, game, groupCount);
        if (groups && groups.length === groupCount) {
          return {
            pair: makePatternGroup("pair", removeTilesFromArray(sortedTiles, tile, needNormal, true), useCaishen, tile),
            groups,
            caishenUsed: useCaishen + countCaishenInPattern(groups),
          };
        }
      }
    }
  }

  if (maxCaishen >= 2) {
    const groups = findGroupsWithCaishen(sortedTiles, maxCaishen - 2, game, groupCount);
    if (groups && groups.length === groupCount) {
      return {
        pair: makePatternGroup("pair", [], 2, caishenTiles[0]),
        groups,
        caishenUsed: maxCaishen,
      };
    }
  }

  return null;
}

function findGroupsWithCaishen(tiles, caishenCount, game, groupLimit) {
  if (typeof groupLimit === "number" && groupLimit < 0) {
    return null;
  }

  if (tiles.length === 0) {
    if (caishenCount % 3 === 0) {
      const groups = [];
      for (let index = 0; index < caishenCount / 3; index += 1) {
        groups.push(makePatternGroup("triplet", [], 3, game ? game.caishen : null));
      }
      return typeof groupLimit === "number" && groups.length !== groupLimit ? null : groups;
    }
    return null;
  }

  if (typeof groupLimit === "number" && groupLimit === 0) {
    return null;
  }

  const sortedTiles = tiles.slice().sort(compareTiles);
  const firstTile = sortedTiles[0];

  for (let normalCount = Math.min(3, countSameTiles(sortedTiles, firstTile)); normalCount >= 1; normalCount -= 1) {
    const needCaishen = 3 - normalCount;
    if (needCaishen <= caishenCount) {
      const removed = removeTilesFromArray(sortedTiles, firstTile, normalCount);
      const groups = findGroupsWithCaishen(
        removed,
        caishenCount - needCaishen,
        game,
        typeof groupLimit === "number" ? groupLimit - 1 : undefined
      );
      if (groups) {
        return [makePatternGroup("triplet", removeTilesFromArray(sortedTiles, firstTile, normalCount, true), needCaishen, firstTile)].concat(groups);
      }
    }
  }

  if (NUMBER_TYPES.includes(firstTile.type)) {
    const sequenceValues = [firstTile.value, firstTile.value + 1, firstTile.value + 2];
    if (sequenceValues[2] <= 9) {
      const sequenceTiles = [];
      let needCaishen = 0;
      let remaining = sortedTiles.slice();

      sequenceValues.forEach((value) => {
        const index = remaining.findIndex((tile) => tile.type === firstTile.type && tile.value === value);
        if (index === -1) {
          needCaishen += 1;
        } else {
          sequenceTiles.push(remaining.splice(index, 1)[0]);
        }
      });

      if (needCaishen <= caishenCount) {
        const groups = findGroupsWithCaishen(
          remaining,
          caishenCount - needCaishen,
          game,
          typeof groupLimit === "number" ? groupLimit - 1 : undefined
        );
        if (groups) {
          return [makePatternGroup("sequence", sequenceTiles, needCaishen, firstTile)].concat(groups);
        }
      }
    }
  }

  return null;
}

function makePatternGroup(type, tiles, caishenUsed, targetTile) {
  return {
    type,
    tiles,
    caishenUsed,
    target: targetTile ? { type: targetTile.type, value: targetTile.value, name: targetTile.name } : null,
  };
}

function completeWinningPattern(pattern) {
  if (!pattern || !pattern.pair || !Array.isArray(pattern.groups) || pattern.groups.length !== 5) {
    return null;
  }

  const sequenceCount = pattern.groups.filter((group) => group.type === "sequence").length;
  const tripletCount = pattern.groups.filter((group) => group.type === "triplet").length;
  const patternInfo = getBasicPatternInfo(sequenceCount, tripletCount);

  if (!patternInfo) {
    return null;
  }

  return {
    ...pattern,
    sequenceCount,
    tripletCount,
    patternKey: patternInfo.key,
    patternName: patternInfo.name,
    patternText: patternInfo.text,
  };
}

function getBasicPatternInfo(sequenceCount, tripletCount) {
  const key = `${sequenceCount}-${tripletCount}`;
  const patterns = {
    "5-0": { key: "fiveSequences", name: "五顺胡", text: "11, 123, 123, 123, 123, 123" },
    "4-1": { key: "fourSequencesOneTriplet", name: "四顺一刻", text: "11, 123, 123, 123, 123, 111" },
    "3-2": { key: "threeSequencesTwoTriplets", name: "三顺二刻", text: "11, 123, 123, 123, 111, 111" },
    "2-3": { key: "twoSequencesThreeTriplets", name: "二顺三刻", text: "11, 123, 123, 111, 111, 111" },
    "1-4": { key: "oneSequenceFourTriplets", name: "一顺四刻", text: "11, 123, 111, 111, 111, 111" },
    "0-5": { key: "fiveTriplets", name: "五刻胡", text: "11, 111, 111, 111, 111, 111" },
  };

  return sequenceCount + tripletCount === 5 ? patterns[key] || null : null;
}

function countTilesInGroups(groups) {
  return groups.reduce((total, group) => total + group.tiles.length, 0);
}

function countCaishenInPattern(groups) {
  return groups.reduce((total, group) => total + group.caishenUsed, 0);
}

function calculateScore(game, seat, winType) {
  const player = game.players[seat];
  const winningTiles = getWinningTiles(game, seat, winType);
  const winningPattern = findWinningPatternForPlayer(game, seat, winningTiles);
  const baseTaiItems = [];
  const specialTaiItems = [];
  const effectiveWinType = winType || player.lastWinType || "";

  addFlowerScore(player, baseTaiItems);
  addCaishenScore(game, player, baseTaiItems);
  addKongScore(player, baseTaiItems);
  addHonorTripletScore(seat, player, winningPattern, baseTaiItems);
  addSpecialScores(game, seat, player, winningPattern, effectiveWinType, specialTaiItems);

  let rawTai = baseTaiItems.concat(specialTaiItems).reduce((sum, item) => sum + item.tai, 0);
  const doubled = rawTai >= 13;
  const totalTai = doubled ? rawTai * 2 : rawTai;

  if (doubled) {
    specialTaiItems.push({ name: "13 台以上翻倍", tai: rawTai, note: `原始 ${rawTai} 台，翻倍为 ${totalTai} 台` });
  }

  return {
    totalTai,
    rawTai,
    doubled,
    baseTaiItems,
    specialTaiItems,
    winningPattern,
    winType: effectiveWinType,
    seat,
  };
}

function addFlowerScore(player, items) {
  const groups = [
    { name: "春夏秋冬", count: player.flowers.filter((tile) => ["春", "夏", "秋", "冬"].includes(tile.value)).length },
    { name: "梅兰竹菊", count: player.flowers.filter((tile) => ["梅", "兰", "竹", "菊"].includes(tile.value)).length },
    { name: "白板", count: player.flowers.filter(isWhiteTile).length },
  ];

  groups.forEach((group) => {
    const tai = getFlowerGroupTai(group.count);
    if (tai > 0) {
      items.push({ name: `白板 / 花牌：${group.name} ${group.count} 张`, tai });
    }
  });
}

function addCaishenScore(game, player, items) {
  const count = countCaishen(player.hand, game);
  if (count === 0) {
    return;
  }

  const big = isBigTile(game.caishen, player.seat);
  const tai = big ? 3 + Math.max(0, count - 1) * 4 : 2 + Math.max(0, count - 1) * 3;
  items.push({ name: `${big ? "大牌" : "小牌"}财神 ${count} 张`, tai });
}

function addKongScore(player, items) {
  player.melds.forEach((meld) => {
    const big = isBigTile(meld.tiles[0], player.seat);
    if (meld.type === "anKong") {
      items.push({ name: `${big ? "大牌" : "小牌"}暗杠`, tai: big ? 5 : 4 });
    } else if (meld.type === "mingKong" || meld.type === "buKong") {
      items.push({ name: `${big ? "大牌" : "小牌"}明杠`, tai: big ? 4 : 3 });
    }
  });
}

function addHonorTripletScore(seat, player, pattern, items) {
  const groups = pattern ? pattern.groups : [];
  const allGroups = groups.concat(player.melds.map((meld) => ({ type: "triplet", tiles: meld.tiles, caishenUsed: 0 })));
  const ownWind = SEAT_NAMES[seat].slice(0, 1);

  allGroups.forEach((group) => {
    const tile = group.tiles[0];
    if (group.type === "triplet" && tile && ((tile.type === "jian" && ["中", "发"].includes(tile.value)) || tile.value === ownWind)) {
      items.push({ name: `${tile.name}刻子`, tai: 1 });
    }
  });
}

function addSpecialScores(game, seat, player, pattern, winType, items) {
  const allTiles = getAllPlayerTiles(player);
  const effectiveTiles = getEffectivePatternTiles(player, pattern).filter((tile) => !isFlower(tile));
  const normalTiles = allTiles.filter((tile) => !isCaishen(tile, game) && !isFlower(tile));
  const suits = new Set(effectiveTiles.filter((tile) => NUMBER_TYPES.includes(tile.type)).map((tile) => tile.type));
  const hasHonor = effectiveTiles.some((tile) => tile.type === "feng" || tile.type === "jian");
  const caishenCount = countCaishen(player.hand, game);

  if (pattern && pattern.caishenUsed === 0) items.push({ name: "硬牌", tai: 7 });
  if (["自摸", "杠上开花", "海底捞月"].includes(winType)) items.push({ name: "自摸", tai: 1 });
  if (player.isMenqing && player.flowers.length === 0 && caishenCount === 0) items.push({ name: "门清", tai: 13 });
  if (suits.size === 1 && !hasHonor) items.push({ name: "清一色", tai: 13 });
  if (suits.size === 0 && hasHonor) items.push({ name: "字一色", tai: 13 });
  if (suits.size === 1 && hasHonor) items.push({ name: "混一色", tai: 7 });
  if (isPengPengHu(player, pattern)) items.push({ name: "碰碰胡", tai: 7 });
  if (hasFourWinds(effectiveTiles)) items.push({ name: "四风齐", tai: 13 });
  if (winType === "海底捞月") items.push({ name: "海底捞月", tai: 3 });
  if (winType === "抢杠胡") items.push({ name: "抢杠胡", tai: 3 });
  if (winType === "杠上开花") items.push({ name: "杠上开花", tai: 3 });
  if (player.hand.length === 17 && player.lastAction === "draw" && player.hand.length - caishenCount === 16) items.push({ name: "单吊", tai: 13 });
  if (hasCaishenTriplet(pattern)) items.push({ name: "财神汇", tai: 7 });
  if (winType === "天胡" || (game.turnCount === 1 && seat === game.dealer && winType === "自摸")) {
    items.push({ name: "天胡", tai: 13 });
  }
  if (winType === "地胡" || (game.turnCount === 1 && seat !== game.dealer && winType === "点炮")) {
    items.push({ name: "地胡", tai: 13 });
  }
  if (caishenCount >= 4) items.push({ name: "4 财神", tai: 13 });
  if (player.initialCaishenCount >= 5) items.push({ name: "起手 5 财神", tai: 25 });
  if (player.initialCaishenCount >= 6) items.push({ name: "起手 6 财神", tai: 50 });
}

function canPeng(game, seat, tile) {
  return !isFlower(tile) && !isCaishen(tile, game) && countSameTiles(game.players[seat].hand, tile) >= 2;
}

function canMingKong(game, seat, tile) {
  return !isFlower(tile) && !isCaishen(tile, game) && countSameTiles(game.players[seat].hand, tile) >= 3;
}

function canChi(game, seat, tile) {
  return !isCaishen(tile, game) && Boolean(findChiTiles(game.players[seat].hand, tile, game));
}

function findChiTiles(hand, tile, game) {
  if (!tile || !NUMBER_TYPES.includes(tile.type)) {
    return null;
  }

  const candidates = [
    [tile.value - 2, tile.value - 1],
    [tile.value - 1, tile.value + 1],
    [tile.value + 1, tile.value + 2],
  ];

  for (let index = 0; index < candidates.length; index += 1) {
    const values = candidates[index];
    if (!values.every((value) => value >= 1 && value <= 9)) {
      continue;
    }

    const first = hand.find(
      (handTile) => !isCaishen(handTile, game) && handTile.type === tile.type && handTile.value === values[0]
    );
    const second = hand.find(
      (handTile) =>
        !isCaishen(handTile, game) && handTile.type === tile.type && handTile.value === values[1] && handTile !== first
    );

    if (first && second) {
      return [first, second];
    }
  }

  return null;
}

function getWinningTiles(game, seat, winType) {
  if (
    game.pendingAction &&
    ["点炮", "地胡", "抢杠胡"].includes(winType) &&
    game.pendingAction.winSeats.includes(seat)
  ) {
    return game.players[seat].hand.concat([game.pendingAction.tile]);
  }

  return game.players[seat].hand;
}

function removeClaimedDiscard(game, seat, tile) {
  const discards = game.players[seat].discards;
  const index = discards.length - 1;

  if (index >= 0 && sameTile(discards[index], tile)) {
    discards.splice(index, 1);
  }
}

function getFlowerGroupTai(count) {
  if (count === 1) return 1;
  if (count === 2) return 3;
  if (count === 3) return 5;
  if (count >= 4) return 10;
  return 0;
}

function isWhiteTile(tile) {
  return tile && tile.type === "jian" && tile.value === "白";
}

function isBigTile(tile, seat) {
  if (!tile) return false;
  const ownWind = SEAT_NAMES[seat].slice(0, 1);
  return tile.value === ownWind || (tile.type === "jian" && ["中", "发"].includes(tile.value));
}

function getEffectivePatternTiles(player, pattern) {
  const patternTiles = pattern
    ? pattern.groups.flatMap(expandPatternGroup).concat(expandPatternGroup(pattern.pair))
    : player.hand;
  return patternTiles.concat(player.melds.flatMap((meld) => meld.tiles));
}

function expandPatternGroup(group) {
  if (!group) return [];
  const tiles = group.tiles.slice();
  for (let index = 0; index < group.caishenUsed; index += 1) {
    tiles.push(group.target || { type: "caishen", value: "财神", name: "财神" });
  }
  return tiles;
}

function getAvailableSelfKongs(game, seat) {
  const player = game.players[seat];
  const kongs = [];

  player.hand.forEach((tile) => {
    if (!isFlower(tile) && !isCaishen(tile, game) && countSameTiles(player.hand, tile) >= 4 && !kongs.some((kong) => sameTile(kong.tile, tile))) {
      kongs.push({ type: "anKong", tile });
    }
  });

  player.melds.forEach((meld) => {
    if (meld.type === "peng") {
      const tile = meld.tiles[0];
      if (player.hand.some((handTile) => sameTile(handTile, tile))) {
        kongs.push({ type: "buKong", tile, meld });
      }
    }
  });

  return kongs;
}

function getHumanActions(game) {
  if (!game || game.result) {
    return [];
  }

  if (game.phase === "discard" && game.currentTurn === "east") {
    const actions = [];
    if (canWin(game, "east")) actions.push("hu");
    if (getAvailableSelfKongs(game, "east").length) actions.push("gang");
    return actions;
  }

  if (game.phase === "action" && game.pendingAction) {
    const actions = [];
    if (game.pendingAction.winSeats.includes("east")) actions.push("hu");
    if (game.pendingAction.kongSeats.includes("east")) actions.push("gang");
    if (game.pendingAction.pengSeats.includes("east")) actions.push("peng");
    if (game.pendingAction.chiSeats.includes("east")) actions.push("chi");
    if (actions.length) actions.push("pass");
    return actions;
  }

  return [];
}

function humanAction(action) {
  const game = window.Mahjong.currentGame;

  if (!game || game.result) {
    return;
  }

  if (action === "hu") {
    if (game.phase === "discard" && game.currentTurn === "east" && canWin(game, "east")) {
      winGame(game, "east", game.players.east.lastWinType || "自摸");
    } else if (game.phase === "action" && game.pendingAction && game.pendingAction.winSeats.includes("east")) {
      winGame(game, "east", game.pendingAction.robKong ? "抢杠胡" : game.pendingAction.winType || "点炮");
    }
  } else if (action === "peng") {
    performPeng("east");
  } else if (action === "chi") {
    performChi("east");
  } else if (action === "gang") {
    if (game.phase === "action") {
      performMingKong("east");
    } else {
      performSelfKong("east", getAvailableSelfKongs(game, "east")[0]);
    }
  } else if (action === "pass") {
    passAction();
  }
}

function isPair(tileA, tileB) {
  return Boolean(tileA && tileB && sameTile(tileA, tileB));
}

function isTriplet(tiles) {
  return Array.isArray(tiles) && tiles.length === 3 && isPair(tiles[0], tiles[1]) && isPair(tiles[1], tiles[2]);
}

function isSequence(tiles) {
  if (!Array.isArray(tiles) || tiles.length !== 3) return false;
  const sortedTiles = tiles.slice().sort(compareTiles);
  const [first, second, third] = sortedTiles;
  return NUMBER_TYPES.includes(first.type) && first.type === second.type && second.type === third.type && second.value === first.value + 1 && third.value === second.value + 1;
}

function sameTile(tileA, tileB) {
  return Boolean(tileA && tileB && tileA.type === tileB.type && tileA.value === tileB.value);
}

function countSameTiles(tiles, targetTile) {
  return tiles.filter((tile) => sameTile(tile, targetTile)).length;
}

function countCaishen(tiles, game) {
  return tiles.filter((tile) => isCaishen(tile, game)).length;
}

function removeTilesFromHand(hand, targetTile, count) {
  const removed = [];

  for (let index = hand.length - 1; index >= 0 && removed.length < count; index -= 1) {
    if (sameTile(hand[index], targetTile)) {
      removed.push(hand.splice(index, 1)[0]);
    }
  }

  return removed;
}

function removeTilesFromArray(tiles, targetTile, count, returnRemoved) {
  const result = tiles.slice();
  const removed = [];

  for (let index = result.length - 1; index >= 0 && removed.length < count; index -= 1) {
    if (sameTile(result[index], targetTile)) {
      removed.push(result.splice(index, 1)[0]);
    }
  }

  return returnRemoved ? removed : result;
}

function getAllPlayerTiles(player) {
  return player.hand.concat(player.flowers).concat(player.melds.flatMap((meld) => meld.tiles));
}

function isPengPengHu(player, pattern) {
  return Boolean(pattern && pattern.groups.every((group) => group.type === "triplet") && player.melds.every((meld) => meld.type !== "chi"));
}

function hasFourWinds(tiles) {
  const winds = new Set(tiles.filter((tile) => tile.type === "feng").map((tile) => tile.value));
  return ["东", "南", "西", "北"].every((wind) => winds.has(wind));
}

function hasCaishenTriplet(pattern) {
  return Boolean(pattern && pattern.groups.some((group) => group.caishenUsed === 3));
}

function isLastWallTile(game) {
  return game.wall.length === 0;
}

function clearAllTimers() {
  clearInterval(countdownTimer);
  clearTimeout(aiTimer);
  countdownTimer = null;
  aiTimer = null;
}

function compareTiles(tileA, tileB) {
  const typeOrder = { wan: 1, tong: 2, tiao: 3, feng: 4, jian: 5, hua: 6 };
  if (typeOrder[tileA.type] !== typeOrder[tileB.type]) return typeOrder[tileA.type] - typeOrder[tileB.type];
  if (tileA.value > tileB.value) return 1;
  if (tileA.value < tileB.value) return -1;
  return (tileA.id || 0) - (tileB.id || 0);
}

function renderGame(game) {
  const table = document.querySelector("#game-table");
  if (!table || !game) return;
  updateCurrentTai(game);

  table.innerHTML = `
    ${renderTopBar(game)}
    ${renderTable(game)}
    ${renderHand("east", game.players.east, game)}
    ${renderResult(game)}
    ${renderDebugPanel(game)}
  `;

  bindGameEvents(table, game);
}

function renderTopBar(game) {
  const actions = getHumanActions(game);
  const actionText = actions.length ? actions.map(getActionName).join(" / ") : "等待流程";

  return `
    <section class="top-bar">
      ${renderStatusItem("房间", "单机平阳麻将", true)}
      ${renderStatusItem("局数", "第 1 局")}
      ${renderStatusItem("庄家", SEAT_NAMES[game.dealer], true)}
      ${renderStatusItem("当前", SEAT_NAMES[game.currentTurn])}
      ${renderStatusItem("阶段", getPhaseName(game.phase))}
      ${renderStatusItem("倒计时", `${game.secondsLeft} 秒`, game.currentTurn === "east")}
      ${renderStatusItem("牌墙", `${game.wall.length} 张`)}
      ${renderStatusItem("财神", game.caishen.name, true)}
      ${renderStatusItem("提示", actionText, actions.length > 0)}
    </section>
  `;
}

function renderStatusItem(label, value, accent) {
  return `
    <div class="status-item">
      <span class="status-label">${label}</span>
      <span class="status-value ${accent ? "accent" : ""}">${value}</span>
    </div>
  `;
}

function renderTable(game) {
  return `
    <section class="game-table">
      ${renderWall(game)}
      ${renderPlayers(game)}
      ${renderCenterBoard(game)}
      ${renderDiscards(game)}
      ${renderMelds(game)}
      ${renderCurrentDiscard(game)}
      ${renderActions(game)}
    </section>
  `;
}

function renderCenterBoard(game) {
  return `
    <div class="center-board">
      <div class="wind-cross">
        <span class="wind-west">西</span>
        <span class="wind-north">北</span>
        <strong class="timer-number">${game.secondsLeft}</strong>
        <span class="wind-south">南</span>
        <span class="wind-east">东</span>
      </div>
      <div class="center-stats">
        <span>牌墙<strong>${game.wall.length}</strong></span>
        <span>财神<strong>${game.caishen.name}</strong></span>
        <span>阶段<strong>${getPhaseName(game.phase)}</strong></span>
        <span>当前<strong>${SEAT_NAMES[game.currentTurn]}</strong></span>
      </div>
    </div>
  `;
}

function renderPlayers(game) {
  return SEATS.map((seat) => renderPlayerSeat(seat, game.players[seat], game)).join("");
}

function renderPlayerSeat(seat, player, game) {
  const isCurrent = game.currentTurn === seat;
  const status = game.result
    ? "已结算"
    : isCurrent && game.phase === "discard"
      ? "思考中"
      : isCurrent && game.phase === "draw"
        ? "摸牌中"
        : game.pendingAction && hasPendingAction(game, seat)
          ? "可操作"
          : "等待";

  return `
    <article class="player-seat seat-${seatToPosition(seat)} ${isCurrent ? "current" : ""}">
      <div class="avatar">${SEAT_NAMES[seat].slice(0, 1)}</div>
      <div class="seat-main">
        <div class="seat-name">
          <span>${player.name}</span>
          ${seat === game.dealer ? `<span class="dealer-badge">庄</span>` : ""}
        </div>
        <div class="seat-meta">
          <span>${player.hand.length} 张</span>
          <span>花 ${player.flowers.length}</span>
          <span>台 ${estimateVisibleTai(player, game)}</span>
          <span class="seat-state">${status}</span>
        </div>
        ${seat !== "east" ? renderOpponentHand(player) : ""}
        <div class="seat-melds">${renderPlayerMelds(player, game)}</div>
        <div class="seat-flowers">${renderFlowers(player, game)}</div>
      </div>
    </article>
  `;
}

function renderHand(seat, player, game) {
  const canPlay = seat === "east" && game.currentTurn === "east" && game.phase === "discard" && !game.result;
  const tiles = player.hand
    .map((tile, index) => ({ tile, index }))
    .sort((a, b) => compareTiles(a.tile, b.tile));

  return `
    <section class="bottom-hand">
      <div class="bottom-melds">${renderPlayerMelds(player, game)}</div>
      <div class="hand-row">
        ${tiles.map(({ tile, index }) => renderTile(tile, game, {
          button: true,
          playable: canPlay,
          disabled: !canPlay,
          data: `data-east-tile="${index}"`,
        })).join("")}
      </div>
    </section>
  `;
}

function renderDiscards(game) {
  return SEATS.map((seat) => {
    const player = game.players[seat];
    const latestIndex = player.discards.length - 1;
    const tiles = player.discards.map((tile, index) => renderTile(tile, game, {
      size: "mini",
      latest: isLatestDiscard(game, seat, tile, index, latestIndex),
    })).join("");

    return `
      <div class="discard-zone discard-${seat}">
        ${tiles || `<span class="empty">暂无弃牌</span>`}
      </div>
    `;
  }).join("");
}

function renderMelds(game) {
  return "";
}

function renderWall(game) {
  const count = Math.max(0, game.wall.length);
  const top = Math.min(26, Math.ceil(count * 0.28));
  const right = Math.min(18, Math.ceil(count * 0.18));
  const bottom = Math.min(20, Math.ceil(count * 0.18));
  const left = Math.min(18, Math.max(0, count - top - right - bottom));

  return `
    <div class="wall wall-top">${renderWallTiles(top)}</div>
    <div class="wall wall-right">${renderWallTiles(right)}</div>
    <div class="wall wall-bottom">${renderWallTiles(bottom)}</div>
    <div class="wall wall-left">${renderWallTiles(left)}</div>
  `;
}

function renderActions(game) {
  const actions = getHumanActions(game);

  return `
    <div class="action-panel">
      ${actions.map((action) => `
        <button type="button" class="action-button ${action}" data-action="${action}" title="${getActionName(action)}">
          ${getActionName(action)}
        </button>
      `).join("")}
    </div>
  `;
}

function renderResult(game) {
  const result = game.result;
  const score = result ? result.score : null;
  const pattern = score ? score.winningPattern : null;

  return `
    <section class="result-modal ${result ? "show" : ""}">
      ${result ? `
        <div class="result-card">
          <h2 class="result-title">${result.name} ${result.winType}</h2>
          <div class="result-summary">
            <div class="result-stat"><span>赢家</span><strong>${result.name}</strong></div>
            <div class="result-stat"><span>胡牌方式</span><strong>${result.winType}</strong></div>
            <div class="result-stat"><span>总台数</span><strong>${score.totalTai}</strong></div>
            <div class="result-stat"><span>翻倍</span><strong>${score.doubled ? "是" : "否"}</strong></div>
          </div>
          <div class="result-grid">
            <section class="result-section">
              <h3>基础台数</h3>
              <ul>${renderTaiItems(score.baseTaiItems)}</ul>
            </section>
            <section class="result-section">
              <h3>特殊台型</h3>
              <ul>${renderTaiItems(score.specialTaiItems)}</ul>
            </section>
            <section class="result-section">
              <h3>玩家结算</h3>
              <ul>${renderSettlementSummary(game, result)}</ul>
            </section>
            <section class="result-section">
              <h3>牌型拆解</h3>
              <pre class="pattern-code">${pattern ? JSON.stringify(pattern, null, 2) : "无"}</pre>
            </section>
          </div>
          <div class="result-actions">
            <button type="button" class="restart-button" data-restart>重新开局</button>
          </div>
        </div>
      ` : ""}
    </section>
  `;
}

function renderTaiItems(items) {
  return items.length ? items.map((item) => `<li>${item.name}：${item.tai} 台${item.note ? `（${item.note}）` : ""}</li>`).join("") : "<li>无</li>";
}

function renderDebugPanel(game) {
  return `
    <section class="debug-panel">
      <button type="button" class="debug-toggle" data-debug-toggle>调试</button>
      <div class="debug-body">
        <div class="debug-actions">
          <button type="button" data-debug-action="printGameState">状态</button>
          <button type="button" data-debug-action="runRuleTests">规则测试</button>
          <button type="button" data-debug-action="testWinCase">胡牌样例</button>
          <button type="button" data-restart>重开</button>
        </div>
        <p class="debug-log">
          控制台可用：window.Mahjong.createWall()、window.Mahjong.getCaishen(window.Mahjong.currentGame)、window.Mahjong.canWin(window.Mahjong.currentGame, "east")、window.Mahjong.findWinningPattern(window.Mahjong.currentGame, "east")。
          当前：${SEAT_NAMES[game.currentTurn]} / ${getPhaseName(game.phase)}
        </p>
      </div>
    </section>
  `;
}

function renderCurrentDiscard(game) {
  if (!game.lastDiscard || !game.lastDiscard.tile) {
    return `<div class="current-discard"></div>`;
  }

  return `<div class="current-discard">${renderTile(game.lastDiscard.tile, game)}</div>`;
}

function renderOpponentHand(player) {
  const shown = Math.min(8, player.hand.length);
  return `
    <div class="opponent-hand">
      ${Array.from({ length: shown }, () => `<span class="tile-back"></span>`).join("")}
      <span class="hand-count">${player.hand.length}</span>
    </div>
  `;
}

function renderPlayerMelds(player, game) {
  if (!player.melds.length) {
    return `<span class="empty">无副露</span>`;
  }

  return player.melds.map((meld) => `
    <span class="meld-group">
      <span class="meld-label">${getMeldName(meld.type)}</span>
      ${meld.tiles.map((tile) => renderTile(tile, game, { size: "mini", back: meld.concealed })).join("")}
    </span>
  `).join("");
}

function renderFlowers(player, game) {
  if (!player.flowers.length) {
    return `<span class="empty">无花牌</span>`;
  }

  return player.flowers.map((tile) => renderTile(tile, game, { size: "mini" })).join("");
}

function renderTile(tile, game, options) {
  const settings = options || {};
  if (settings.back) {
    return `<span class="tile-back"></span>`;
  }

  const tag = settings.button ? "button" : "span";
  const classes = [
    "tile",
    settings.size || "",
    isCaishen(tile, game) ? "caishen" : "",
    isFlower(tile) ? "flower" : "",
    settings.latest ? "latest" : "",
    settings.playable ? "playable" : "",
  ].filter(Boolean).join(" ");
  const type = settings.button ? ` type="button"` : "";
  const disabled = settings.disabled ? " disabled" : "";
  const data = settings.data ? ` ${settings.data}` : "";

  return `<${tag} class="${classes}"${type}${disabled}${data}>${tile.name}</${tag}>`;
}

function renderWallTiles(count) {
  return Array.from({ length: count }, () => `<span class="wall-tile"></span>`).join("");
}

function renderSettlementSummary(game, result) {
  return SEATS.map((seat) => {
    const sign = seat === result.seat ? "+" : result.seat ? "-" : "";
    const tai = result.score ? result.score.totalTai : 0;
    return `<li>${SEAT_NAMES[seat]}：${sign}${tai} 台</li>`;
  }).join("");
}

function bindGameEvents(table, game) {
  table.querySelectorAll("[data-east-tile]").forEach((button) => {
    button.addEventListener("click", () => discardTile("east", Number(button.dataset.eastTile)));
  });
  table.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => humanAction(button.dataset.action));
  });
  table.querySelectorAll("[data-restart]").forEach((button) => {
    button.addEventListener("click", restartGame);
  });
  const debugPanel = table.querySelector(".debug-panel");
  const debugToggle = table.querySelector("[data-debug-toggle]");
  if (debugToggle && debugPanel) {
    debugToggle.addEventListener("click", () => debugPanel.classList.toggle("open"));
  }
  table.querySelectorAll("[data-debug-action]").forEach((button) => {
    button.addEventListener("click", () => runDebugAction(button.dataset.debugAction));
  });
}

function runDebugAction(action) {
  if (action === "printGameState") {
    printGameState();
  } else if (action === "runRuleTests") {
    console.log(runRuleTests());
  } else if (action === "testWinCase") {
    console.log(testWinCase("fiveSequences"));
  }
}

function hasPendingAction(game, seat) {
  const action = game.pendingAction;
  return Boolean(
    action &&
      (action.winSeats.includes(seat) ||
        action.kongSeats.includes(seat) ||
        action.pengSeats.includes(seat) ||
        action.chiSeats.includes(seat))
  );
}

function isLatestDiscard(game, seat, tile, index, latestIndex) {
  return Boolean(game.lastDiscard && game.lastDiscard.seat === seat && sameTile(game.lastDiscard.tile, tile) && index === latestIndex);
}

function seatToPosition(seat) {
  return { east: "bottom", south: "right", west: "top", north: "left" }[seat] || seat;
}

function estimateVisibleTai(player, game) {
  return player.currentTai || 0;
}

function updateCurrentTai(game) {
  SEATS.forEach((seat) => {
    game.players[seat].currentTai = calculateScore(game, seat).rawTai;
  });
}

function getPhaseName(phase) {
  if (phase === "draw") return "摸牌";
  if (phase === "discard") return "出牌";
  if (phase === "action") return "操作";
  if (phase === "ended") return "结束";
  return phase;
}

function getActionName(action) {
  return { hu: "胡", peng: "碰", chi: "吃", gang: "杠", pass: "过" }[action] || action;
}

function getMeldName(type) {
  return { chi: "吃", peng: "碰", mingKong: "明杠", anKong: "暗杠", buKong: "补杠" }[type] || type;
}

function restartGame() {
  startGame();
  return window.Mahjong.currentGame;
}

function printGameState() {
  const game = window.Mahjong.currentGame;
  if (!game) return null;
  const state = {
    dealer: game.dealer,
    currentTurn: game.currentTurn,
    phase: game.phase,
    caishen: game.caishen,
    wallCount: game.wall.length,
    players: {},
    result: game.result,
  };

  SEATS.forEach((seat) => {
    const player = game.players[seat];
    state.players[seat] = {
      handCount: player.hand.length,
      flowers: player.flowers.map((tile) => tile.name),
      melds: player.melds.map((meld) => ({ type: meld.type, tiles: meld.tiles.map((tile) => tile.name) })),
      discards: player.discards.map((tile) => tile.name),
      canWin: canWin(game, seat),
    };
  });

  console.log(state);
  return state;
}

function setHand(seat, tiles) {
  const game = window.Mahjong.currentGame;
  if (!game || !game.players[seat] || !Array.isArray(tiles)) return false;
  game.players[seat].hand = tiles.slice();
  renderGame(game);
  return true;
}

function setWall(tiles) {
  const game = window.Mahjong.currentGame;
  if (!game || !Array.isArray(tiles)) return false;
  game.wall = tiles.slice();
  renderGame(game);
  return true;
}

function forceTurn(seat) {
  const game = window.Mahjong.currentGame;
  if (!game || !game.players[seat]) return false;
  clearAllTimers();
  game.currentTurn = seat;
  game.phase = "discard";
  renderGame(game);
  return true;
}

function forceDraw(seat, tile) {
  const game = window.Mahjong.currentGame;
  if (!game || !game.players[seat] || !tile) return false;
  game.players[seat].hand.push(tile);
  game.players[seat].lastDrawTile = tile;
  renderGame(game);
  return true;
}

function forceDiscard(seat, tile) {
  const game = window.Mahjong.currentGame;
  if (!game || !game.players[seat] || !tile) return false;
  const player = game.players[seat];
  const index = player.hand.findIndex((handTile) => sameTile(handTile, tile));
  if (index === -1) return false;
  clearAllTimers();
  game.currentTurn = seat;
  game.phase = "discard";
  return discardTile(seat, index);
}

function testWinCase(name) {
  const cases = {
    fiveSequences: [
      t("wan", 1), t("wan", 1),
      t("wan", 1), t("wan", 2), t("wan", 3),
      t("wan", 2), t("wan", 3), t("wan", 4),
      t("tong", 1), t("tong", 2), t("tong", 3),
      t("tong", 4), t("tong", 5), t("tong", 6),
      t("tiao", 7), t("tiao", 8), t("tiao", 9),
    ],
    fiveTriplets: [
      t("wan", 1), t("wan", 1),
      t("wan", 2), t("wan", 2), t("wan", 2),
      t("wan", 3), t("wan", 3), t("wan", 3),
      t("tong", 4), t("tong", 4), t("tong", 4),
      t("tiao", 5), t("tiao", 5), t("tiao", 5),
      t("feng", "东", "东"), t("feng", "东", "东"), t("feng", "东", "东"),
    ],
    randomFalse: [
      t("wan", 1), t("wan", 2), t("wan", 5), t("wan", 8), t("tong", 1), t("tong", 4),
      t("tong", 9), t("tiao", 2), t("tiao", 6), t("tiao", 9), t("feng", "东", "东"),
      t("feng", "南", "南"), t("feng", "西", "西"), t("jian", "中", "中"), t("jian", "发", "发"),
      t("jian", "白", "白板"), t("wan", 7),
    ],
  };
  const hand = cases[name];
  return hand ? { hand, pattern: findWinningPattern(hand), canWin: canWinBasic(hand) } : Object.keys(cases);
}

function runRuleTests() {
  return {
    wallCount: createWall().length,
    fiveSequences: testWinCase("fiveSequences").canWin,
    fiveTriplets: testWinCase("fiveTriplets").canWin,
    randomFalse: testWinCase("randomFalse").canWin,
  };
}

function t(type, value, name) {
  return { type, value, name: name || `${value}` };
}

function startGame() {
  clearAllTimers();
  window.Mahjong.currentGame = createGame();
  renderGame(window.Mahjong.currentGame);
  if (checkInitialSpecialWin(window.Mahjong.currentGame)) {
    return;
  }
  handleTurn();
}

function checkInitialSpecialWin(game) {
  const richCaishenSeat = SEATS.find((seat) => game.players[seat].initialCaishenCount >= 5);

  if (richCaishenSeat) {
    const count = game.players[richCaishenSeat].initialCaishenCount;
    winGame(game, richCaishenSeat, count >= 6 ? "起手六财神" : "起手五财神");
    return true;
  }

  if (findWinningPattern(game, game.dealer)) {
    winGame(game, game.dealer, "天胡");
    return true;
  }

  return false;
}

window.Mahjong = {
  createWall,
  createGame,
  startGame,
  discardTile,
  canWinBasic,
  canWin,
  findWinningPattern,
  calculateScore,
  getCaishen,
  isCaishen,
  isPair,
  isTriplet,
  isSequence,
  performChi,
  performPeng,
  performMingKong,
  performSelfKong,
  passAction,
  restartGame,
  printGameState,
  setHand,
  setWall,
  forceTurn,
  forceDraw,
  forceDiscard,
  testWinCase,
  runRuleTests,
  currentGame: null,
};

document.addEventListener("DOMContentLoaded", startGame);
