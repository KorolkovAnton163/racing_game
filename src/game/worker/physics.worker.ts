import * as Comlink from 'comlink'
import { support } from '../utils/wasm';
import {Physics} from "../physics/Physics";
importScripts(support ? 'ammo.wasm.js' : 'ammo.js');

const Module = { TOTAL_MEMORY: 256 * 1024 * 1024 };

class Wrapper {
    public physics: Physics;

    private last: number;

    private accumulator: number = 0;

    private readonly FIXED_STEP = 1 / 120;

    private readonly MAX_FRAME_TIME = 0.1;

    public init(): Promise<void> {
        return new Promise((resolve) => {
            Ammo().then(() => {
                this.physics = new Physics();

                self.postMessage({ msg: 'ready' });

                this.last = performance.now();

                this.loop();

                resolve();
            });
        });
    }

    private loop(): void {
        const now = performance.now();
        const frameTime = Math.min((now - this.last) / 1000, this.MAX_FRAME_TIME);

        this.last = now;
        this.accumulator += frameTime;

        let updates = null;

        while (this.accumulator >= this.FIXED_STEP) {
            updates = this.physics.update(this.FIXED_STEP * 1000);
            this.accumulator -= this.FIXED_STEP;
        }

        if (updates) {
            self.postMessage({ msg: 'updates', updates });
        }

        setTimeout(() => {
            this.loop();
        }, this.FIXED_STEP * 500);
    }
}

Comlink.expose(Wrapper)
