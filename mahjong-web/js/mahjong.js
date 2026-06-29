console.log("mahjong loaded");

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

window.Mahjong = { createWall };
