import type { BoardView } from "../core/boardView";
import type { MatchSetup } from "../core/match";
import { drawnAssets } from "./assets/drawnAssets";
import { Keyboard } from "./input/keyboard";
import { BoardRenderer } from "./render/boardRenderer";
import "./shared/bridge";
import { SimClient } from "./sim/simClient";
import { ScreenStack } from "./ui/screen";
import { playScreen } from "./ui/screens/playScreen";
import { titleScreen } from "./ui/screens/titleScreen";

/** Wires the parts together. Screens get this and nothing global. */
export class App {
  readonly sim = new SimClient();
  readonly screens: ScreenStack;
  readonly keyboard: Keyboard;
  /** What the canvas shows. */
  views: readonly BoardView[] = [];

  constructor(root: HTMLElement, canvas: HTMLCanvasElement) {
    this.keyboard = new Keyboard(window, {
      onNav: (command) => this.screens.top?.onNav(command),
      onPress: (code) => {
        if (code === "F11") void window.desktop.toggleFullscreen();
        else this.screens.top?.onPress?.(code);
      },
      onChange: () => this.screens.top?.onKeysChanged?.(),
    });
    this.screens = new ScreenStack(root, () => this.keyboard.releaseAll());

    const renderer = new BoardRenderer(canvas, drawnAssets);
    const draw = () => {
      renderer.draw(this.views);
      requestAnimationFrame(draw);
    };
    draw();
    this.showTitle();
  }

  showTitle(): void {
    this.screens.show(titleScreen(this));
  }

  play(setup: MatchSetup): void {
    this.screens.show(playScreen(this, setup));
  }
}

new App(document.querySelector("#screens")!, document.querySelector("canvas")!);
