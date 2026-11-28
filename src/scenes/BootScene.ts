import Phaser from 'phaser';
import { makeTextures } from '../art';

/** Runs once at start-up: creates every picture, then shows the title screen. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    makeTextures(this);
    this.scene.start('Title');
  }
}
