import { describe, expect, it } from "vitest";
import { flatTerrain } from "./testing";
import { World } from "./world";

function tradeWorld(): { world: World; marketA: ReturnType<World["placeBuilding"]>; marketB: ReturnType<World["placeBuilding"]> } {
  const world = new World(flatTerrain(60, 1.5), []);
  const player = world.addPlayer();
  player.culture = "egyptian";
  player.majorGod = "ra";
  player.resources.food = 500;
  player.resources.wood = 500;
  player.resources.gold = 500;
  const marketA = world.placeBuilding("egyptian-market", 0, -20, 0);
  marketA.state = "complete";
  marketA.progress = 1;
  const marketB = world.placeBuilding("egyptian-market", 0, 20, 0);
  marketB.state = "complete";
  marketB.progress = 1;
  return { world, marketA, marketB };
}

function run(world: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 20); i++) world.tick(1 / 20);
}

describe("market exchange", () => {
  it("sells a resource for gold and moves the rate", () => {
    const { world, marketA } = tradeWorld();
    const foodRate = world.marketRates.food;
    const received = world.exchangeAtMarket(marketA, "food", "gold", 100);
    expect(received).toBe(Math.floor(100 * foodRate));
    expect(world.player(0).resources.food).toBe(400);
    expect(world.player(0).resources.gold).toBeCloseTo(500 + received, 5);
    expect(world.marketRates.food).toBeLessThan(foodRate);
  });

  it("buys a resource with gold at the inverse rate", () => {
    const { world, marketA } = tradeWorld();
    const woodRate = world.marketRates.wood;
    const received = world.exchangeAtMarket(marketA, "gold", "wood", 100);
    expect(received).toBe(100);
    expect(world.player(0).resources.gold).toBeCloseTo(500 - Math.ceil(100 / woodRate), 5);
    expect(world.marketRates.wood).toBeGreaterThan(woodRate);
  });

  it("refuses exchanges the player cannot pay for or favor trades", () => {
    const { world, marketA } = tradeWorld();
    world.player(0).resources.food = 10;
    expect(world.exchangeAtMarket(marketA, "food", "gold", 100)).toBe(0);
    expect(world.exchangeAtMarket(marketA, "food" as never, "gold", 100)).toBe(0);
    expect(world.marketQuote("food", "food", 100)).toBeNull();
  });
});

describe("caravan routes", () => {
  it("pays gold for a completed round trip between markets", () => {
    const { world, marketA, marketB } = tradeWorld();
    const caravan = world.spawn("egyptian-caravan", 0, -18, 0);
    const goldBefore = world.player(0).resources.gold;
    expect(world.tradeOrder([caravan], marketB)).toBe(1);
    expect(caravan.state).toBe("trade");
    expect(caravan.tradeFrom).toBe(marketA);
    expect(caravan.tradeTo).toBe(marketB);
    // 40 units each way at speed 4.6 plus two loading stops is well under 30s.
    run(world, 30);
    expect(world.player(0).resources.gold).toBeGreaterThan(goldBefore);
    expect(world.player(0).resources.gold - goldBefore).toBe(world.tradeIncomeBetween(marketA, marketB));
    expect(caravan.state).toBe("trade");
  });

  it("a newly trained caravan starts its route automagically", () => {
    const { world, marketA } = tradeWorld();
    world.player(0).resources.wood = 1000;
    world.player(0).resources.gold = 1000;
    expect(world.train(marketA, "egyptian-caravan")).toBe(true);
    run(world, 21);
    const caravan = world.units.find((u) => u.def.id === "egyptian-caravan");
    expect(caravan).toBeDefined();
    expect(caravan!.state).toBe("trade");
    expect(caravan!.tradeFrom?.id).toBe(marketA.id);
  });

  it("stops the route when a market falls", () => {
    const { world, marketA, marketB } = tradeWorld();
    const caravan = world.spawn("egyptian-caravan", 0, -18, 0);
    expect(world.tradeOrder([caravan], marketB)).toBe(1);
    marketB.hp = 1;
    world.dealDamage({ damage: 999, type: "crush", range: 0, rate: 0 }, "siege", {}, marketB);
    expect(marketB.alive).toBe(false);
    run(world, 2);
    expect(caravan.tradeFrom).toBeNull();
    expect(caravan.state).toBe("idle");
    void marketA;
  });
});
