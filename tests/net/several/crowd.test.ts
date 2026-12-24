// GDD 5.1, 5.2, 9.1 and 9.2: large rooms.
import { expect, test } from "vitest";
import { Button } from "../../support/drive";
import { OnlineTable, type Buttons } from "../../support/online";
import { GOOD, modern, POOR, setupOf } from "../../support/severalGuests";

test.each([["8 players on 8 computers", 8, 8], ["99 players on 14 computers", 99, 14]] as const)("%s agree", (_name, seats, computers) => {
  const games = ["tetra", "blob", "capsule", "panel"] as const;
  const setup = setupOf(...Array.from({ length: seats }, (_, seat) => modern(games[seat % 4]!)));
  const online = new OnlineTable(setup, 3, [GOOD, POOR], Array.from({ length: seats }, (_, seat) => seat % computers));
  const drop: Buttons = (frame) => (frame % 20 === 0 ? Button.HardDrop : frame % 7 === 0 ? Button.Left : 0);
  // Many copies of 99 boards take long, so this one only starts the round.
  const ticks = seats > 8 ? 130 : 900;
  for (let i = 0; i < ticks; i++) online.tick(setup.seats.map(() => drop));
  for (const round of online.rounds) round.paused = true;
  for (let i = 0; i < 80; i++) online.tick(setup.seats.map(() => drop));
  expect(online.desyncs()).toEqual([]);
  for (const boards of online.boards()) expect(boards).toEqual(online.boards()[0]);
});
